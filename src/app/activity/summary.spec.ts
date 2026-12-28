import { Job } from '../core/api';
import { en } from '../i18n/en';
import { resultMood, resultText } from './summary';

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
    hasLog: false,
  }));

describe('the result of the queue', () => {
  it('never counts what was cancelled as done', () => {
    expect(resultText(jobs('done', 'done', 'cancelled'), en, 'en-US')).toBe('2 tasks finished');
    expect(resultText(jobs('cancelled', 'cancelled'), en, 'en-US')).toBe('Cancelled');
    expect(resultMood(jobs('cancelled'))).toBeNull();
  });

  it('is bad news as soon as something failed', () => {
    expect(resultText(jobs('done', 'failed'), en, 'en-US')).toBe('1 of 2 tasks failed');
    expect(resultMood(jobs('done', 'failed'))).toBe('bad');
  });
});
