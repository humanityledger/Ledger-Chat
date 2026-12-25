/** docs/privacy/DATA_INVENTORY.md and /docs/data-inventory: the evidence exists, and what the server can read is said in both. */
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PRESENCE_TTL_S } from '@/lib/chat/presencePolicy';
import { dataInventory } from '@/lib/docs/pages/security';
import { SERVER_CAN_READ } from '@/lib/privacy/server-sees';

const inventory = readFileSync('docs/privacy/DATA_INVENTORY.md', 'utf8');
const page = JSON.stringify(dataInventory.blocks);

describe('who sees what', () => {
  it('every file the inventory names is there', () => {
    const files = [...inventory.matchAll(/`((?:app|lib|components|docs|scripts|public)\/[^`*]+\.[a-z]+)`/g)].map((m) => m[1]);
    expect(files.length).toBeGreaterThan(25);
    expect(files.filter((f) => !existsSync(f))).toEqual([]);
  });
  it('the public page has what the inventory has: stories, locations, GIFs, blocks, support, settings and the agent', () => {
    for (const name of ['Stories', 'Locations you share', 'GIFs', 'People you blocked', 'Support tickets and reports', 'Your settings', 'What you ask Ledger Chat Agent']) expect(page).toContain(`["${name}",`);
  });
  it('stories are never called end to end encrypted', () => {
    expect(page).toMatch(/our server, for 24 hours: they are not end to end encrypted/);
    expect(SERVER_CAN_READ.some((r) => r.label === 'Status updates')).toBe(true);
  });
  it('says how long the last time online is kept, as the code keeps it', () => {
    expect(page).toContain(`keeps the last time for ${PRESENCE_TTL_S / 86_400} days`);
  });
});
