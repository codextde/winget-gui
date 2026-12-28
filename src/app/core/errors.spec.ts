import { toAppError } from './errors';

describe('toAppError', () => {
  it('passes errors from Rust through', () => {
    const error = { code: 'disk_full', detail: '0x80070070' };
    expect(toAppError(error)).toBe(error);
  });

  it('wraps anything else', () => {
    expect(toAppError(new Error('boom'))).toEqual({ code: 'unknown', detail: 'boom' });
    expect(toAppError('command not found')).toEqual({
      code: 'unknown',
      detail: 'command not found',
    });
    expect(toAppError(undefined)).toEqual({ code: 'unknown', detail: 'undefined' });
  });
});
