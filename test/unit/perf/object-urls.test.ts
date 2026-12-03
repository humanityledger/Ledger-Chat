/**
 * Perf phase 2: object URLs are released. Counted per feature folder, because a URL is often
 * created in a hook and revoked by the component that shows it (Studio: useStudio → LedgerStudio).
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { inventory } from '../../../scripts/perf/inventory.mjs';

describe('object URLs', () => {
  it('no feature folder in components/ or hooks/ creates more object URLs than it revokes', () => {
    const inv = inventory(['components', 'hooks']);
    const byFolder: Record<string, { create: number; revoke: number }> = {};
    for (const [file, c] of Object.entries(inv.files) as Array<[string, { createObjectURL: number; revokeObjectURL: number }]>) {
      const folder = file.split('/').slice(0, 2).join('/');
      byFolder[folder] ??= { create: 0, revoke: 0 };
      byFolder[folder].create += c.createObjectURL;
      byFolder[folder].revoke += c.revokeObjectURL;
    }
    expect(Object.entries(byFolder).filter(([, v]) => v.create > v.revoke).map(([f]) => f)).toEqual([]);
  });

  it('the decrypted record file is released when replaced or unmounted', () => {
    expect(fs.readFileSync('components/chat/RecordCard.tsx', 'utf8')).toContain('useEffect(() => () => { if (fileUrl) URL.revokeObjectURL(fileUrl); }, [fileUrl]);');
  });
});
