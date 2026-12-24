/**
 * Design 030 (24 Dec 2026, wave 87): the first sync of a new installation, in the desktop content
 * column. The view comes only from lib/sync/device-setup.ts; nothing measures chat-by-chat progress,
 * time left, communities or files, so none of them is drawn.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { READY_VISIBLE_MS, type DeviceSetup } from '@/lib/sync/device-setup';
import { FIRST_SYNC_BODY, firstSyncEndsIn, firstSyncView } from '@/lib/sync/first-sync';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const T0 = 1_766_000_000_000;
const base: DeviceSetup = { phase: 'none', total: 0, opened: 0, at: T0, history: false };

describe('firstSyncView (030)', () => {
  it('shows nothing when this is not a new installation', () => {
    expect(firstSyncView(base, T0)).toBeNull();
    expect(firstSyncView({ ...base, phase: 'bogus' as DeviceSetup['phase'] }, T0)).toBeNull();
  });

  it('opening: the title, the chats on the contact list and a word with its icon kind', () => {
    const v = firstSyncView({ ...base, phase: 'opening', total: 26 }, T0)!;
    expect(v.phase).toBe('opening');
    expect(v.title).toBe('Preparing your chats on this device');
    expect(v.total).toBe(26);
    expect([v.chatsStatus, v.chatsWord]).toEqual(['muted', 'Opening']);
    expect(v.note).toBe('Your other devices were asked to add this one to your chats.');
    // It stays as long as the run goes, however long that is.
    expect(firstSyncView({ ...base, phase: 'opening', total: 26 }, T0 + 60 * 60_000)?.phase).toBe('opening');
    expect(firstSyncEndsIn({ ...base, phase: 'opening', total: 26 }, T0)).toBeNull();
  });

  it('ready: shown for READY_VISIBLE_MS, as the chat list strip, then «Choose a chat» again', () => {
    const ready: DeviceSetup = { ...base, phase: 'ready', total: 26, opened: 4 };
    const v = firstSyncView(ready, T0 + 1_000)!;
    expect(v.title).toBe('Your chats are on this device');
    expect([v.chatsStatus, v.chatsWord]).toEqual(['ok', 'Ready here']);
    // The total is the contact list, not the DMs this run happened to create.
    expect(v.total).toBe(26);
    expect(firstSyncView(ready, T0 + READY_VISIBLE_MS - 1)).not.toBeNull();
    expect(firstSyncView(ready, T0 + READY_VISIBLE_MS)).toBeNull();
    expect(firstSyncEndsIn(ready, T0 + 2_000)).toBe(READY_VISIBLE_MS - 2_000);
    expect(firstSyncEndsIn(ready, T0 + READY_VISIBLE_MS)).toBeNull();
  });

  it('partial: a warning word and the retry note, kept until a later run changes it', () => {
    const v = firstSyncView({ ...base, phase: 'partial', total: 26 }, T0 + 10 * 60_000)!;
    expect(v.title).toBe('Some chats are not on this device yet');
    expect([v.chatsStatus, v.chatsWord]).toEqual(['warn', 'Not all yet']);
    expect(v.note).toMatch(/tried again about every minute/);
  });

  it('earlier messages: only says they arrive when native history sync runs', () => {
    expect(firstSyncView({ ...base, phase: 'opening', total: 3 }, T0)!.earlier).toBe('They stay on your other devices. New ones arrive here.');
    expect(firstSyncView({ ...base, phase: 'opening', total: 3, history: true }, T0)!.earlier).toBe('They arrive when another of your devices is open.');
  });

  it('no count when the state has none (a run that threw before counting)', () => {
    expect(firstSyncView({ ...base, phase: 'partial', total: 0 }, T0)!.total).toBeNull();
    expect(firstSyncView({ ...base, phase: 'partial', total: -2 }, T0)!.total).toBeNull();
    expect(firstSyncView({ ...base, phase: 'partial', total: 2.5 }, T0)!.total).toBeNull();
  });

  it('the state it reads is the one set around bootstrapNewDevice', () => {
    const hook = read('hooks/useOwnDevicesCoverage.ts');
    expect(hook).toContain("setDeviceSetup({ phase: 'opening', total: peers.length, opened: 0, history: sync.historyActive() })");
    expect(hook).toMatch(/finally \{[\s\S]*setDeviceSetup\(r \? \{ phase: r\.failed \? 'partial' : 'ready'/);
  });
});

describe('FirstSyncPanel in the content column (030)', () => {
  const panel = read('components/chat/list/FirstSyncPanel.tsx');
  const pane = read('components/chat/list/ChatPickPane.tsx');
  const lib = read('lib/sync/first-sync.ts');

  it('ChatPickPane draws it instead of «Choose a chat» only while there is a view', () => {
    expect(pane).toContain('const firstSync = useFirstSync(setup);');
    expect(pane).toContain('{firstSync ? <FirstSyncPanel view={firstSync} onNewChat={onNewChat} /> : (');
    expect(pane.match(/<h1\b/g)?.length).toBe(1);
  });

  it('has the board structure with ld pieces: one h1, the body line, a card, a note and New chat', () => {
    expect(panel.match(/<h1\b/g)?.length).toBe(1);
    expect(panel).toContain('<h1 className="ld-title mt-4">{tr(view.title)}</h1>');
    expect(panel).toContain('<p className="ld-meta mt-1.5">{tr(FIRST_SYNC_BODY)}</p>');
    expect(panel).toContain('<LdCard>');
    expect(panel).toContain('trailing={<LdStatus kind={view.chatsStatus}>{tr(view.chatsWord)}</LdStatus>}');
    expect(panel).toContain('<LdNote icon=');
    expect(panel).toContain('onClick={onNewChat} className="ld-btn ld-btn--secondary"');
  });

  it('is calm and draws nothing that is not measured', () => {
    // The comments name what is left out; the code must not draw it.
    const code = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    for (const src of [panel, lib].map(code)) {
      expect(src).not.toMatch(/animate-|motion\.|Lottie|hover:|setInterval|#25D366/i);
      expect(src).not.toMatch(/progress|of \{total\}|\bseconds?\b|\bcommunities\b|recent files/i);
    }
  });

  it('every text goes through tr() and is in es, de, ru and zh', () => {
    const keys = [
      'Preparing your chats on this device', 'Your chats are on this device', 'Some chats are not on this device yet',
      FIRST_SYNC_BODY, 'Opening', 'Ready here', 'Not all yet', '{total} on your contact list', 'Earlier messages',
      'They arrive when another of your devices is open.', 'They stay on your other devices. New ones arrive here.',
      'They are tried again about every minute; keeping another of your devices open helps.',
      'Your other devices were asked to add this one to your chats.', 'Chats', 'New chat',
    ];
    for (const k of keys) expect(lib + panel).toContain(k);
    for (const l of ['es', 'de', 'ru', 'zh']) {
      const d = JSON.parse(read(`lib/i18n/messages/${l}.json`)) as Record<string, string>;
      for (const k of keys) expect(d[k], `${l}: ${k}`).toBeTruthy();
      expect(d['{total} on your contact list']).toContain('{total}');
    }
  });
});

describe('Harness, shots, board and map (030)', () => {
  it('the chat list harness shows it at 1440 with a fixed state, and the shots include it', () => {
    const harness = read('components/chat/e2e/ChatListHarness.tsx');
    expect(harness).toContain("if (st === 'first-sync') return { phase: 'opening', total: 26");
    expect(harness).toContain("if (st === 'first-sync-partial') return { phase: 'partial'");
    expect(harness).toContain('setup={harnessFirstSync()}');
    const shots = read('scripts/ui/screenshots.mjs');
    expect(shots).toContain("['harness-chatlist-first-sync', '/chat?e2e=chatlist&state=first-sync']");
    expect(shots).toContain("['harness-chatlist-first-sync-partial', '/chat?e2e=chatlist&state=first-sync-partial']");
  });

  it('the board says what the code does and marks the rest as proposed', () => {
    const gen = read('docs/design/canvas/gen/batchH.py');
    const at = gen.indexOf("web('SyncInicial.dc.html'");
    const board = gen.slice(at, gen.indexOf("# Copia de seguridad del historial", at));
    expect(board).toContain('Preparando tus chats en este dispositivo');
    expect(board).toContain("status('muted', 'Abriendo')");
    expect(board).toContain('[FUNCIÓN PROPUESTA]');
    expect(board).not.toContain('Unos 40 s');
    expect(board).not.toContain("srow('Comunidades'");
  });

  it('map row 030 is «Integrado» and points at the components', () => {
    const map = read('docs/design/INTEGRATION_MAP.md');
    const row = map.split('\n').find((l) => l.startsWith('| 030 |'))!;
    expect(row).toContain('components/chat/list/FirstSyncPanel.tsx');
    expect(row).toMatch(/\| Integrado \|$/);
  });
});
