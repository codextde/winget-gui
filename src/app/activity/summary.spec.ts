import { Job } from '../core/api';
import { en } from '../i18n/en';
import { onlyFailure, resultMood, resultText } from './summary';

const jobs = (...states: Job['state'][]): Job[] =>
  states.map((state, index) => ({
    jobId: index,
    kind: 'install',
    id: `App.${index}`,
    name: `App ${index}`,
    catalog: 'winget',
    state,
    progress: null,
    bytesDone: null,
    bytesTotal: null,
    error: null,
    reboot: false,
    unchanged: false,
    hasLog: false,
  }));

describe('the result of the queue', () => {
  it('never counts what was cancelled as done', () => {
    expect(resultText(jobs('done', 'done', 'cancelled'), en, 'en-US')).toBe('2 tasks finished');
    expect(resultText(jobs('cancelled', 'cancelled'), en, 'en-US')).toBe('Cancelled');
    expect(resultMood(jobs('cancelled'))).toBeNull();
  });

  it('is bad news as soon as something failed', () => {
    expect(resultMood(jobs('done', 'failed'))).toBe('bad');
  });

  it('names the app when one failed, and counts when several did', () => {
    const one = jobs('done', 'failed', 'done');
    expect(onlyFailure(one)?.name).toBe('App 1');
    expect(resultText(one, en, 'en-US')).toBe('App 1 couldn’t be installed');

    const several = jobs('failed', 'done', 'failed');
    expect(onlyFailure(several)).toBeNull();
    expect(resultText(several, en, 'en-US')).toBe('2 of 3 tasks failed');
  });

  it('does not call an update without effect a success', () => {
    const [first, ...others] = jobs('done', 'done');
    const list = [{ ...first, unchanged: true }, ...others];
    expect(resultMood(list)).toBe('bad');
    expect(resultText(list, en, 'en-US')).toBe('App 0: Windows still lists the old version');
  });
});
