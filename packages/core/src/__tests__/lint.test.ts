/**
 * Tests for the project linter.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { lintProject, formatReport } from '../lint/index.js';

let tmp: string;
beforeEach(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'duet-lint-'));
  await fs.writeFile(path.join(tmp, 'a.ts'), '// TODO: refactor\nconst x = 1;\ndebugger;\n');
  await fs.writeFile(path.join(tmp, 'b.txt'), '   \n');
  await fs.mkdir(path.join(tmp, 'node_modules'));
  await fs.writeFile(path.join(tmp, 'node_modules', 'skip.ts'), '// TODO skip');
});
afterEach(async () => {
  await fs.rm(tmp, { recursive: true, force: true });
});

describe('lintProject', () => {
  it('finds issues', async () => {
    const r = await lintProject(tmp);
    expect(r.issues.find((i) => i.rule === 'no-todo')).toBeDefined();
    expect(r.issues.find((i) => i.rule === 'no-debugger')).toBeDefined();
  });

  it('ignores node_modules', async () => {
    const r = await lintProject(tmp);
    const nodeMod = r.issues.find((i) => i.file.includes('node_modules'));
    expect(nodeMod).toBeUndefined();
  });

  it('formatReport', async () => {
    const r = await lintProject(tmp);
    const s = formatReport(r);
    expect(s).toContain('Lint report');
    expect(s).toContain('TODO');
  });
});
