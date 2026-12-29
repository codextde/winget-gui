//! Installs, updates and removals run one after the other: Windows Installer allows only one at a time anyway.

use std::panic::{AssertUnwindSafe, catch_unwind};
use std::path::PathBuf;
use std::sync::atomic::{AtomicU8, Ordering};
use std::sync::{Arc, Condvar, Mutex, MutexGuard};
use std::time::{Duration, Instant};

use crate::error::{AppError, Outcome};
use crate::model::{Job, JobRequest, JobState};
use crate::winget::OURSELVES;

const PROGRESS_INTERVAL: Duration = Duration::from_millis(100);

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Progress {
    pub working: bool,
    pub fraction: Option<f64>,
    pub bytes: Option<(u64, u64)>,
}

/// What the user wants from the running job.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u8)]
pub enum Wish {
    GoOn,
    /// Asked for while it was downloading. Once the installer runs, it is too late.
    Cancel,
    /// The installer hangs: leave it alone and go on with the next job.
    StopWaiting,
}

/// What a running job reports to and hears from the queue.
pub struct Control<'a> {
    wish: &'a AtomicU8,
    report: &'a dyn Fn(Progress),
}

impl Control<'_> {
    pub fn wish(&self) -> Wish {
        match self.wish.load(Ordering::Relaxed) {
            wish if wish == Wish::Cancel as u8 => Wish::Cancel,
            wish if wish == Wish::StopWaiting as u8 => Wish::StopWaiting,
            _ => Wish::GoOn,
        }
    }

    pub fn report(&self, progress: Progress) {
        (self.report)(progress);
    }
}

pub struct Finished {
    pub outcome: Outcome,
    pub log: Option<PathBuf>,
}

pub type Run = dyn Fn(&JobRequest, &Control) -> Finished + Send + Sync;
pub type Changed = dyn Fn(&[Job]) + Send + Sync;

#[derive(Default)]
struct State {
    jobs: Vec<Job>,
    last_id: u32,
    wish: Arc<AtomicU8>,
    last_report: Option<Instant>,
}

struct Inner {
    state: Mutex<State>,
    wake: Condvar,
    changed: Box<Changed>,
}

#[derive(Clone)]
pub struct Queue(Arc<Inner>);

impl Queue {
    pub fn start(run: Box<Run>, changed: Box<Changed>) -> Self {
        let queue = Self(Arc::new(Inner {
            state: Mutex::default(),
            wake: Condvar::new(),
            changed,
        }));
        let worker = queue.clone();
        std::thread::Builder::new()
            .name("jobs".into())
            .spawn(move || worker.work(&run))
            .expect("the job thread starts");
        queue
    }

    pub fn jobs(&self) -> Vec<Job> {
        self.lock().jobs.clone()
    }

    pub fn busy(&self) -> bool {
        self.lock().jobs.iter().any(|job| !job.state.finished())
    }

    pub fn log(&self, job_id: u32) -> Option<PathBuf> {
        self.lock().jobs.iter().find(|job| job.job_id == job_id)?.log.clone()
    }

    pub fn enqueue(&self, requests: Vec<JobRequest>) {
        let mut state = self.lock();
        for request in requests {
            if state.jobs.iter().any(|job| job.request.id == request.id && !job.state.finished()) {
                continue;
            }
            // A new try replaces what the same app ended with before.
            state.jobs.retain(|job| job.request.id != request.id);
            state.last_id += 1;
            let job_id = state.last_id;
            state.jobs.push(waiting(job_id, request));
        }
        self.publish(state);
        self.0.wake.notify_all();
    }

    /// Takes back a waiting job or stops a download. Once the installer runs it is too late.
    pub fn cancel(&self, job_id: u32) {
        let mut state = self.lock();
        let Some(job) = state.jobs.iter_mut().find(|job| job.job_id == job_id) else {
            return;
        };
        match job.state {
            JobState::Queued => job.state = JobState::Cancelled,
            JobState::Downloading => return state.wish.store(Wish::Cancel as u8, Ordering::Relaxed),
            _ => return,
        }
        self.publish(state);
    }

    /// Goes on with the next job while an installer that hangs is left alone.
    pub fn stop_waiting(&self, job_id: u32) {
        let state = self.lock();
        if state.jobs.iter().any(|job| job.job_id == job_id && job.state == JobState::Working) {
            state.wish.store(Wish::StopWaiting as u8, Ordering::Relaxed);
        }
    }

    pub fn retry(&self, job_id: u32) {
        let request = self
            .lock()
            .jobs
            .iter()
            .find(|job| job.job_id == job_id && job.state.finished())
            .map(|job| job.request.clone());
        if let Some(request) = request {
            self.enqueue(vec![request]);
        }
    }

    pub fn clear_finished(&self) {
        let mut state = self.lock();
        state.jobs.retain(|job| !job.state.finished());
        self.publish(state);
    }

    fn work(&self, run: &Run) {
        loop {
            let (job_id, request, wish) = self.next();
            let report = |progress| self.report(job_id, progress);
            let control = Control { wish: &wish, report: &report };
            let finished = catch_unwind(AssertUnwindSafe(|| run(&request, &control))).unwrap_or_else(|_| Finished {
                outcome: Outcome::Failed(AppError::unknown("internal error")),
                log: None,
            });
            self.finish(job_id, finished);
        }
    }

    fn next(&self) -> (u32, JobRequest, Arc<AtomicU8>) {
        let mut state = self.lock();
        loop {
            let queued = |job: &Job| job.state == JobState::Queued;
            let others = |job: &Job| queued(job) && job.request.id != OURSELVES;
            // Our own installer closes this app, so it has to wait for everyone else.
            let first = state.jobs.iter().position(others);
            if let Some(index) = first.or_else(|| state.jobs.iter().position(queued)) {
                state.wish = Arc::default();
                state.last_report = None;
                let wish = state.wish.clone();
                let job = &mut state.jobs[index];
                job.state = if job.request.kind == crate::model::JobKind::Uninstall {
                    JobState::Working
                } else {
                    JobState::Downloading
                };
                let next = (job.job_id, job.request.clone(), wish);
                self.publish(state);
                return next;
            }
            state = self.0.wake.wait(state).unwrap_or_else(|poisoned| poisoned.into_inner());
        }
    }

    fn report(&self, job_id: u32, progress: Progress) {
        let mut state = self.lock();
        let recent = state.last_report.is_some_and(|last| last.elapsed() < PROGRESS_INTERVAL);
        let Some(job) = state.jobs.iter_mut().find(|job| job.job_id == job_id) else {
            return;
        };
        let next = if progress.working { JobState::Working } else { JobState::Downloading };
        // winget repeats itself several times a second; a new stage is always passed on.
        if recent && job.state == next {
            return;
        }
        job.state = next;
        job.progress = progress.fraction.filter(|fraction| (0.0..=1.0).contains(fraction));
        (job.bytes_done, job.bytes_total) = progress.bytes.unzip();
        state.last_report = Some(Instant::now());
        self.publish(state);
    }

    fn finish(&self, job_id: u32, finished: Finished) {
        let mut state = self.lock();
        let Some(job) = state.jobs.iter_mut().find(|job| job.job_id == job_id) else {
            return;
        };
        (job.progress, job.bytes_done, job.bytes_total) = (None, None, None);
        job.has_log = finished.log.is_some();
        job.log = finished.log;
        match finished.outcome {
            Outcome::Unchanged => {
                job.state = JobState::Done;
                job.unchanged = true;
            }
            Outcome::Done { reboot } => {
                job.state = JobState::Done;
                job.reboot = reboot;
            }
            Outcome::Cancelled => job.state = JobState::Cancelled,
            Outcome::Failed(error) => {
                job.state = JobState::Failed;
                job.error = Some(error);
            }
        }
        self.publish(state);
    }

    fn publish(&self, state: MutexGuard<State>) {
        // Still under the lock, so the interface gets every change in order.
        (self.0.changed)(&state.jobs);
    }

    fn lock(&self) -> MutexGuard<'_, State> {
        self.0.state.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

fn waiting(job_id: u32, request: JobRequest) -> Job {
    Job {
        job_id,
        request,
        state: JobState::Queued,
        progress: None,
        bytes_done: None,
        bytes_total: None,
        error: None,
        reboot: false,
        unchanged: false,
        has_log: false,
        log: None,
    }
}

#[cfg(test)]
mod tests {
    use std::sync::mpsc;

    use super::*;
    use crate::error::ErrorCode;
    use crate::model::JobKind;

    fn request(id: &str) -> JobRequest {
        JobRequest {
            kind: JobKind::Install,
            id: id.into(),
            name: id.into(),
            catalog: Some("winget".into()),
            version: None,
        }
    }

    fn done() -> Finished {
        Finished {
            outcome: Outcome::Done { reboot: false },
            log: None,
        }
    }

    fn wait(queue: &Queue, ready: impl Fn(&[Job]) -> bool) -> Vec<Job> {
        let start = Instant::now();
        loop {
            let jobs = queue.jobs();
            if ready(&jobs) {
                return jobs;
            }
            assert!(start.elapsed() < Duration::from_secs(5), "{jobs:?}");
            std::thread::sleep(Duration::from_millis(5));
        }
    }

    /// Every job runs until something arrives on the channel.
    fn gated() -> (Queue, mpsc::Sender<()>) {
        let (open, gate) = mpsc::channel();
        let gate = Mutex::new(gate);
        let run = move |_: &JobRequest, control: &Control| {
            loop {
                if control.wish() == Wish::Cancel {
                    return Finished {
                        outcome: Outcome::Cancelled,
                        log: None,
                    };
                }
                if gate.lock().unwrap().recv_timeout(Duration::from_millis(5)).is_ok() {
                    return done();
                }
            }
        };
        (Queue::start(Box::new(run), Box::new(|_| {})), open)
    }

    #[test]
    fn our_own_installer_runs_last() {
        let (queue, open) = gated();
        queue.enqueue(vec![request("a"), request(OURSELVES), request("b")]);
        open.send(()).unwrap();
        let jobs = wait(&queue, |jobs| jobs[2].state == JobState::Downloading);
        assert_eq!(jobs[1].state, JobState::Queued);
        open.send(()).unwrap();
        wait(&queue, |jobs| jobs[1].state == JobState::Downloading);
        open.send(()).unwrap();
        wait(&queue, |jobs| jobs.iter().all(|job| job.state == JobState::Done));
    }

    #[test]
    fn jobs_run_one_at_a_time_in_order() {
        let (queue, open) = gated();
        queue.enqueue(vec![request("a"), request("b")]);
        let jobs = wait(&queue, |jobs| jobs[0].state == JobState::Downloading);
        assert_eq!(jobs[1].state, JobState::Queued);
        open.send(()).unwrap();
        let jobs = wait(&queue, |jobs| jobs[1].state == JobState::Downloading);
        assert_eq!(jobs[0].state, JobState::Done);
        assert!(queue.busy());
        open.send(()).unwrap();
        wait(&queue, |jobs| jobs.iter().all(|job| job.state == JobState::Done));
        assert!(!queue.busy());
    }

    #[test]
    fn the_same_app_waits_only_once() {
        let (queue, _open) = gated();
        queue.enqueue(vec![request("a"), request("b"), request("b")]);
        queue.enqueue(vec![request("a")]);
        assert_eq!(queue.jobs().len(), 2);
    }

    #[test]
    fn waiting_and_downloading_jobs_can_be_cancelled() {
        let (queue, _open) = gated();
        queue.enqueue(vec![request("a"), request("b")]);
        let jobs = wait(&queue, |jobs| jobs[0].state == JobState::Downloading);
        queue.cancel(jobs[1].job_id);
        queue.cancel(jobs[0].job_id);
        wait(&queue, |jobs| jobs.iter().all(|job| job.state == JobState::Cancelled));
        queue.retry(jobs[1].job_id);
        let jobs = wait(&queue, |jobs| jobs.iter().any(|job| job.state == JobState::Downloading));
        assert_eq!(jobs.len(), 2);
        queue.cancel(jobs[1].job_id);
        wait(&queue, |jobs| jobs.iter().all(|job| job.state.finished()));
        queue.clear_finished();
        assert!(queue.jobs().is_empty());
    }

    #[test]
    fn a_hanging_installer_can_be_left_alone() {
        let run = |_: &JobRequest, control: &Control| {
            control.report(Progress {
                working: true,
                ..Progress::default()
            });
            while control.wish() != Wish::StopWaiting {
                std::thread::sleep(Duration::from_millis(5));
            }
            Finished {
                outcome: Outcome::Failed(AppError::new(ErrorCode::StoppedWaiting)),
                log: None,
            }
        };
        let queue = Queue::start(Box::new(run), Box::new(|_| {}));
        queue.enqueue(vec![request("a"), request("b")]);
        let jobs = wait(&queue, |jobs| jobs[0].state == JobState::Working);
        queue.cancel(jobs[0].job_id);
        std::thread::sleep(Duration::from_millis(50));
        assert_eq!(queue.jobs()[0].state, JobState::Working);
        queue.stop_waiting(jobs[0].job_id);
        let jobs = wait(&queue, |jobs| jobs[1].state == JobState::Working);
        assert_eq!(jobs[0].state, JobState::Failed);
        queue.stop_waiting(jobs[1].job_id);
    }

    #[test]
    fn a_crash_fails_the_job_and_not_the_queue() {
        let run = |request: &JobRequest, _: &Control| if request.id == "bad" { panic!("boom") } else { done() };
        let queue = Queue::start(Box::new(run), Box::new(|_| {}));
        queue.enqueue(vec![request("bad"), request("good")]);
        let jobs = wait(&queue, |jobs| jobs.iter().all(|job| job.state.finished()));
        assert_eq!(jobs[0].error.as_ref().map(|error| error.code), Some(ErrorCode::Unknown));
        assert_eq!(jobs[1].state, JobState::Done);
    }

    #[test]
    fn progress_is_passed_on_without_flooding() {
        let seen = Arc::new(Mutex::new(Vec::new()));
        let log = seen.clone();
        let run = |_: &JobRequest, control: &Control| {
            for done in 0..1000 {
                control.report(Progress {
                    working: false,
                    fraction: Some(done as f64 / 1000.0),
                    bytes: Some((done, 1000)),
                });
            }
            control.report(Progress {
                working: true,
                ..Progress::default()
            });
            done()
        };
        let queue = Queue::start(
            Box::new(run),
            Box::new(move |jobs| log.lock().unwrap().extend(jobs.iter().map(|job| (job.state, job.bytes_done)))),
        );
        queue.enqueue(vec![request("a")]);
        wait(&queue, |jobs| jobs[0].state == JobState::Done);
        let seen = seen.lock().unwrap();
        assert!(seen.len() < 20, "{}", seen.len());
        assert!(seen.contains(&(JobState::Working, None)));
    }
}
