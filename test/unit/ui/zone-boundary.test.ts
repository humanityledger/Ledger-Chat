/**
 * X-40 (23 Dec 2026): a failure while drawing one panel replaces only that panel with a short
 * notice ("Try again", and "Close" when it can close), never the whole chat, and never shows the
 * error's own text.
 */
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { SafeErrorBoundary, newErrorId } from '@/components/ui/SafeErrorBoundary';

function failed(props: Record<string, unknown> = {}) {
  const b = new SafeErrorBoundary({ children: createElement('p', null, 'panel'), ...props } as never);
  b.state = SafeErrorBoundary.getDerivedStateFromError(new Error('secret detail'));
  return b;
}

describe('the zone boundary', () => {
  it('draws its children while nothing fails', () => {
    const b = new SafeErrorBoundary({ children: createElement('p', null, 'panel') } as never);
    expect(renderToStaticMarkup(b.render() as never)).toBe('<p>panel</p>');
  });

  it('after a failure: a notice with a reference and "Try again", never the error text', () => {
    const b = failed({ zone: 'contact-info' });
    const html = renderToStaticMarkup(b.render() as never);
    expect(html).toContain('Something went wrong');
    expect(html).toContain('Try again');
    expect(html).toContain('data-zone="contact-info"');
    expect(html).toMatch(/e-[0-9a-z]{6}/);
    expect(html).not.toContain('Close');
    // getDerivedStateFromError keeps no error object at all, so its message cannot reach the screen.
    expect(Object.keys(b.state).sort()).toEqual(['errorId', 'hasError']);
  });

  it('offers "Close" when the panel can close, and floats over the screen when asked', () => {
    const onClose = vi.fn();
    const html = renderToStaticMarkup(failed({ onClose, floating: true }).render() as never);
    expect(html).toContain('Close');
    expect(html).toContain('position:fixed');
  });

  it('"Try again" draws the children again', () => {
    const b = failed();
    const setState = vi.spyOn(b, 'setState').mockImplementation((s) => { Object.assign(b.state, s); });
    (b as unknown as { retry: () => void }).retry();
    expect(setState).toHaveBeenCalledWith({ hasError: false, errorId: null });
    expect(renderToStaticMarkup(b.render() as never)).toBe('<p>panel</p>');
  });

  it('writes the zone, the reference and the error to the console (for reports), not to the screen', () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    const b = failed({ zone: 'requests' });
    b.componentDidCatch(new Error('secret detail'), { componentStack: 'at X' } as never);
    expect(quiet.mock.calls[0][0]).toMatch(/^\[zone:requests\] e-[0-9a-z]{6} drawing failed:/);
    quiet.mockRestore();
  });

  it('references are short and vary', () => {
    expect(newErrorId(() => 0)).toBe('e-000000');
    expect(new Set(Array.from({ length: 50 }, () => newErrorId())).size).toBeGreaterThan(45);
  });
});

describe('the wiring', () => {
  const chat = readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
  it.each([
    ['contact-info', 'setShowContactInfo(false)', '<ContactInfoPanel'],
    ['settings', 'setShowFullSettings(false)', '<LedgerSettingsFull'],
    ['requests', 'setShowContactRequests(false)', '<ContactRequestsPanel'],
  ])('the %s panel sits inside its own boundary, which can close it', (zone, close, panel) => {
    const at = chat.indexOf(`zone="${zone}"`);
    expect(at).toBeGreaterThan(0);
    const open = chat.slice(at, at + 200);
    expect(open).toContain(`onClose={() => ${close}}`);
    expect(chat.slice(at, at + 400)).toContain(panel);
  });
  it('the boundary carries the key the animation needs, not the panel', () => {
    expect(chat).toContain('<SafeErrorBoundary key="contact-info-panel"');
    expect(chat).not.toContain('<ContactInfoPanel key="contact-info-panel"');
    expect(chat).toContain('<SafeErrorBoundary key="contact-requests"');
  });
});
