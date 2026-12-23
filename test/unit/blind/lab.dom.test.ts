// @vitest-environment jsdom
/** /lab with no servers given: it says so, and offers no button that would lead nowhere. */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { BlindLab } from '@/components/lab/BlindLab';
import { Between } from '@/components/lab/Between';
import { Wakeups } from '@/components/lab/Wakeups';
import { packInvite, readInvite } from '@/lib/blind/invite';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
const show = (el: React.ReactElement) => { const box = document.createElement('div'); document.body.append(box); root = createRoot(box); act(() => root!.render(el)); };
const at = (id: string) => document.querySelector(`[data-testid="${id}"]`);
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ''; });

describe('/lab', () => {
  it('says first what it is not', () => {
    show(React.createElement(BlindLab));
    const text = document.body.textContent ?? '';
    expect(text).toContain('do not work this way yet, and nobody outside has reviewed it');
    expect(text.indexOf('do not work this way yet')).toBeLessThan(text.indexOf('Write, and look'));
    expect(text).toContain('If the two servers share what they see, they know everything');
  });

  it('without two servers there is nothing to press', () => {
    show(React.createElement(Between));
    expect(at('lab-no-servers')?.textContent).toContain('not connected');
    expect(at('lab-create')).toBeNull();
  });

  it('an invitation is read back whole, and anything else is not one', () => {
    const made = { secret: crypto.getRandomValues(new Uint8Array(32)), box: 1023, round: 892_000_000 };
    expect(readInvite(`#${packInvite(made)}`)).toEqual(made);
    for (const bad of ['', '#', '#lab-demo', `#${packInvite(made)}x`, `#${packInvite(made).slice(1)}`]) expect(readInvite(bad)).toBeNull();
  });
});

describe('the wake-up section of /lab', () => {
  it('shows what today loses and what ours leaves, against the floor', () => {
    show(React.createElement(Wakeups));
    expect(at('wake-bar-today')?.textContent).toContain('100.0 %');
    expect(at('wake-bar-ours')?.textContent).toContain('1.4 %');
    expect(at('wake-bar-floor')?.textContent).toContain('0.8 %');
    expect(document.body.textContent).toContain('Pure chance is 0.4 %');
  });

  it('is honest about it being a simulation and about what Apple does', () => {
    show(React.createElement(Wakeups));
    expect(document.body.textContent).toContain('nobody has run this on a phone');
    expect(at('wake-apple')?.textContent).toContain('one or two background wake-ups an hour');
  });

  it('changes the cost when the period changes, and says the attack does not follow', () => {
    show(React.createElement(Wakeups));
    const costs = () => at('wake-costs')?.textContent ?? '';
    expect(costs()).toContain('2.2 %');
    expect(costs()).toContain('72');
    act(() => { (at('wake-period-60') as HTMLButtonElement).click(); });
    expect(costs()).toContain('0.7 %');
    expect(costs()).toContain('24');
    expect(at('wake-period-60')?.getAttribute('aria-pressed')).toBe('true');
    expect(at('wake-period-note')?.textContent).toContain('360 minutes');
  });
});
