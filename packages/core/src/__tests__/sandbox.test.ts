/**
 * Tests for the sandbox checker.
 */

import { describe, it, expect } from 'vitest';
import { checkSandbox, describeSandbox } from '../tools/sandbox.js';

describe('sandbox', () => {
  it('off mode allows everything', () => {
    expect(() => checkSandbox({ root: '/', mode: 'off' }, '/tmp/x')).not.toThrow();
  });

  it('strict mode blocks outside root', () => {
    expect(() => checkSandbox({ root: '/tmp', mode: 'strict' }, '/etc/passwd')).toThrow();
  });

  it('strict allows inside root', () => {
    expect(() => checkSandbox({ root: '/tmp', mode: 'strict' }, '/tmp/x')).not.toThrow();
  });

  it('blocks dangerous paths', () => {
    expect(() => checkSandbox({ root: '/', mode: 'loose' }, '/home/user/.ssh/id_rsa')).toThrow();
    expect(() => checkSandbox({ root: '/', mode: 'loose' }, '/home/user/.env')).toThrow();
  });

  it('additional roots work', () => {
    expect(() =>
      checkSandbox({ root: '/tmp', mode: 'strict', additionalRoots: ['/var/data'] }, '/var/data/file'),
    ).not.toThrow();
  });

  it('describeSandbox', () => {
    const s = describeSandbox({ root: '/tmp', mode: 'strict' });
    expect(s).toContain('strict');
    expect(s).toContain('/tmp');
  });
});
