/**
 * Tests for the indexFile/findDefinition project intel.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { indexFile, indexProject, findDefinition, dependenciesOf } from '../intel/index.js';

let tmp: string;
beforeEach(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'duet-intel-'));
  await fs.writeFile(
    path.join(tmp, 'a.ts'),
    `import { b } from './b.js';\nexport function foo(): void {}\n`,
  );
  await fs.writeFile(
    path.join(tmp, 'b.ts'),
    `export function bar(): number { return 1; }\nexport class Baz {}\n`,
  );
});
afterEach(async () => {
  await fs.rm(tmp, { recursive: true, force: true });
});

describe('intel', () => {
  it('indexFile', async () => {
    const r = await indexFile(path.join(tmp, 'a.ts'));
    expect(r.imports[0]!.from).toBe('./b.js');
    expect(r.symbols.find((s) => s.name === 'foo')).toBeDefined();
  });

  it('indexProject', async () => {
    const r = await indexProject(tmp);
    expect(r.length).toBe(2);
  });

  it('findDefinition', async () => {
    const r = await indexProject(tmp);
    const d = findDefinition(r, 'Baz');
    expect(d?.kind).toBe('class');
  });

  it('dependenciesOf', async () => {
    const r = await indexFile(path.join(tmp, 'a.ts'));
    expect(dependenciesOf(r)).toContain('./b.js');
  });
});
