/**
 * Every CI job names its image (23 Dec 2026). `ubuntu-latest` had become ubuntu-26.04, whose jobs waited two hours for a machine
 * while the ones that named 22.04 or 24.04 started in seconds: 640 runs in the queue, the required checks among them. Naming
 * it also means that a new image arrives when we change it here, not in the middle of a day.
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';

const dir = '.github/workflows';
const files = readdirSync(dir).filter((f) => /\.ya?ml$/.test(f));

describe('the image of each CI job', () => {
  it('is named', () => {
    expect(files.length).toBeGreaterThan(20);
    const loose = files.flatMap((f) => [...readFileSync(`${dir}/${f}`, 'utf8').matchAll(/runs-on:\s*(\S+)/g)]
      .filter((m) => /-latest\b/.test(m[1])).map((m) => `${f}: ${m[1]}`));
    expect(loose).toEqual([]);
  });
});
