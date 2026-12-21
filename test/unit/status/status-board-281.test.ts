/** Designs 281 and 283 (14 Dec 2026): service status in the app and on the web — a state is an icon and a word. */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

const board = fs.readFileSync('components/status/StatusBoard.tsx', 'utf8');
const css = fs.readFileSync('components/status/status.module.css', 'utf8');

describe('Service status (281, 283)', () => {
  it('every state shows an icon beside its word, never a coloured dot', () => {
    expect(board).toContain('function StateIcon(');
    expect(board).toContain('<StateIcon state={c.state} />');
    expect(board).toContain('<StateIcon state={i.state} size={16} />');
    expect(board).toContain("<StateIcon state={kind ?? 'info'} size={24} />");
    expect(board).not.toMatch(/s\.dot\b|s\.pulse|s\.live/);
    expect(board).toContain('{t(STATE_LABEL[c.state])}');
  });
  it('nothing pulses or blinks (NORMA: no loops)', () => {
    expect(css).not.toMatch(/@keyframes (ping|blink)/);
    expect(css).not.toMatch(/animation:[^;]*infinite/);
  });
});
