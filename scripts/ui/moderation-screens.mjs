#!/usr/bin/env node
/**
 * Screens of docs/plan/PROMPT_MODERACION_Y_SOPORTE.md §6 at every size, with checks (16 Dec 2026).
 *
 * Needs a build with NEXT_PUBLIC_E2E_HARNESS=1 served at BASE (default http://127.0.0.1:3100): it opens
 * /chat?e2e=support, /chat?e2e=operator and /chat?e2e=settings and answers their API calls here
 * (page.route), so no session or database is needed. Chrome: CHROME (default /usr/bin/google-chrome).
 *
 * For each screen and viewport it saves a PNG in docs/audit/screens/2026-12-16-moderation/ and checks:
 *   - no horizontal overflow (scrollWidth <= innerWidth);
 *   - every [data-check-top] element (titles, Close) starts inside the viewport;
 *   - no visible button or link smaller than 44 px in both sides (text links inside a sentence excepted);
 *   - no text field squeezed under 120 px and no button cut on the right (chip rows scroll on purpose).
 * Exits 1 when a check fails. Large text (root size × 2): ZOOM=2. Dark: DARK=1.
 */
import fs from 'node:fs';
import path from 'node:path';

let chromium;
try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = await import('playwright-core')); }

const BASE = process.env.BASE || 'http://127.0.0.1:3100';
const ZOOM = Number(process.env.ZOOM || 1);
const DARK = process.env.DARK === '1';
const OUT = path.resolve('docs/audit/screens/2026-12-16-moderation');
fs.mkdirSync(OUT, { recursive: true });

const VIEWPORTS = [
  { name: '320', width: 320, height: 568, mobile: true },
  { name: '390', width: 390, height: 844, mobile: true },
  { name: '412', width: 412, height: 915, mobile: true },
  { name: '768', width: 768, height: 1024, mobile: true },
  { name: '1280', width: 1280, height: 720, mobile: false },
  { name: '1366x600', width: 1366, height: 600, mobile: false },
  { name: '1920', width: 1920, height: 1080, mobile: false },
];

const now = Date.now();
const iso = (d) => new Date(now - d * 60_000).toISOString();
const LONG = 'Supercalifragilisticexpialidocious-community-name-without-spaces-0x9f8e7d6c5b4a39281706f5e4d3c2b1a0';
const W = (c) => '0x' + c.repeat(40);

const tickets = [
  { id: '00000000-0000-4000-8000-000000000001', ref: 'LC-7KQ2MX', category: 'abuse', subject: `Obscene pictures in the public community ${LONG}`, status: 'WAITING_USER', priority: 'high', createdAt: iso(300), updatedAt: iso(20), unseen: true },
  { id: '00000000-0000-4000-8000-000000000002', ref: 'LC-HB4N8P', category: 'payments', subject: 'A payment is still waiting', status: 'OPEN', priority: 'normal', createdAt: iso(900), updatedAt: iso(600) },
  { id: '00000000-0000-4000-8000-000000000003', ref: 'LC-Z9R3TV', category: 'appeal', subject: 'Appeal: my community was frozen', status: 'RESOLVED', priority: 'high', createdAt: iso(4000), updatedAt: iso(3000) },
];
const thread = {
  ...tickets[0], wallet: W('a'), communityId: 'cm_hola',
  messages: [
    { id: 'm1', author: 'user', body: `There is a public group called hola with obscene pictures. Link: https://ledgerchat.org/join/${LONG}`, createdAt: iso(300) },
    { id: 'm2', author: 'operator', body: 'Thank you. We removed the community and suspended its owner. If you see it again under another name, reply here.', createdAt: iso(20) },
  ],
};
const groups = [
  { key: 'community:cm_hola', kind: 'community', reporters: 4, reasons: { sexual: 3, child_safety: 1 }, reportedAddress: null, communityId: 'cm_hola', evidence: [], status: 'ESCALATED', childSafety: true, first: iso(400), last: iso(30) },
  { key: 'a3f9c2e1b7d84f60a3f9c2e1b7d84f60a3f9c2e1b7d84f60a3f9c2e1b7d84f60', kind: 'message', reporters: 1, reasons: { harassment: 1 }, reportedAddress: W('b'), communityId: null, evidence: [`You will regret this ${LONG}`], status: 'PENDING', childSafety: false, first: iso(90), last: iso(90) },
];
const communities = [
  { id: 'cm_raid1', name: 'free xxx 🔞 ' + LONG, description: 'Created by a new account during a wave', isPrivate: false, ownerAddress: W('f'), createdAt: iso(3), communityMls: true, moderationStatus: 'PENDING_REVIEW', moderationReason: 'The name or description needs a look before it appears in Discover.', moderatedAt: iso(3), members: 1, openReports: 2 },
  { id: 'cm_hola', name: 'hola', description: `Public group ${LONG}`, isPrivate: false, ownerAddress: W('c'), createdAt: iso(5000), communityMls: true, moderationStatus: 'ACTIVE', moderationReason: null, moderatedAt: null, members: 37, openReports: 4 },
  { id: 'cm_books', name: 'Lectores de Vallecas', description: 'Books', isPrivate: true, ownerAddress: W('d'), createdAt: iso(9000), communityMls: true, moderationStatus: 'FROZEN', moderationReason: 'Spam links in every channel', moderatedAt: iso(60), members: 6, openReports: 0 },
];
const suspensions = [
  { id: 's1', wallet: W('c'), reason: 'Obscene content in a public community (hola)', until: null, createdBy: W('e'), createdAt: iso(25), liftedAt: null, liftedBy: null, verifiedPerson: true, live: true },
];
const actions = [
  { id: 'a1', operator: W('e'), action: 'community_remove', targetType: 'community', targetId: 'cm_hola', reason: 'Obscene content in a public community', createdAt: iso(26) },
];
const devices = {
  primary: true,
  devices: Array.from({ length: 5 }, (_, i) => ({ id: `d${i}`, label: `ASUS ROG laptop ${i + 1} · Chrome on Windows`, createdAt: now - 86_400_000 * (i + 1), lastSeenAt: now - 3_600_000 * i, expiresAt: now + 86_400_000 * 6, current: false })),
};

const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

async function mock(page) {
  await page.route('**/api/**', (route) => {
    const u = new URL(route.request().url());
    const p = u.pathname;
    if (p === '/api/support/tickets' && route.request().method() === 'POST') return json(route, { ticket: { ...tickets[0], id: 't-problem', ref: 'LC-7KQ2MX', category: 'bug' } }, 201);
    if (p === '/api/support/tickets') return json(route, { tickets });
    if (p.startsWith('/api/support/tickets/')) return json(route, { ticket: thread });
    if (p === '/api/operator/me') return json(route, { operator: true });
    if (p === '/api/operator/reports') return json(route, { groups });
    if (p === '/api/operator/communities') return json(route, { communities });
    if (p === '/api/operator/suspensions') return json(route, { suspensions });
    if (p === '/api/operator/tickets') return json(route, { tickets: tickets.map((t) => ({ ...t, wallet: W('a') })) });
    if (p.startsWith('/api/operator/tickets/')) return json(route, { ticket: thread });
    if (p === '/api/operator/actions') return json(route, { actions });
    if (p === '/api/operator/switches') return json(route, { reviewAll: false, surgeActive: true, surgeUntil: new Date(now + 45 * 60_000).toISOString() });
    if (p === '/api/auth/link') return json(route, devices);
    return json(route, {}, 200);
  });
}

async function checks(page) {
  return page.evaluate(() => {
    const problems = [];
    const de = document.documentElement;
    if (de.scrollWidth > window.innerWidth + 1) problems.push(`horizontal overflow ${de.scrollWidth} > ${window.innerWidth}`);
    for (const el of document.querySelectorAll('h1, h2, h3, [aria-label="Close"], [data-check-top]')) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const style = getComputedStyle(el);
      if (style.visibility === 'hidden') continue;
      if (r.right > window.innerWidth + 1) problems.push(`cut on the right: ${el.tagName} "${(el.textContent || '').trim().slice(0, 40)}"`);
    }
    // A field squeezed by its neighbours (the first redesign's search box at 390 px) or a control cut on the right.
    for (const el of document.querySelectorAll('input:not([type=checkbox]):not([type=radio]), textarea')) {
      const r = el.getBoundingClientRect();
      if (r.width && r.height && r.width < 120) problems.push(`squeezed field ${Math.round(r.width)} px: ${el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.tagName}`);
    }
    // Text squeezed into a narrow column, one word per line (the first redesign's review-mode box at 390 px).
    for (const el of document.querySelectorAll('p, span, h1, h2, h3')) {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      if (cs.textOverflow === 'ellipsis' || cs.whiteSpace === 'nowrap') continue; // cut on one line on purpose
      const lines = r.height / (parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.3 || 20);
      // Many lines in a narrow column: what one word per line looks like.
      if (r.width && r.width < 140 && lines > 6 && (el.textContent || '').trim().length > 40 && !el.closest('[role="tablist"], [role="radiogroup"]')) problems.push(`squeezed text ${Math.round(r.width)} px: "${(el.textContent || '').trim().slice(0, 30)}"`);
    }
    for (const el of document.querySelectorAll('button, a.ld-btn')) {
      const r = el.getBoundingClientRect();
      if (r.width && r.height && r.right > window.innerWidth + 1 && !el.closest('[role="tablist"], [role="radiogroup"]')) problems.push(`button cut on the right: "${(el.textContent || '').trim().slice(0, 30)}"`);
    }
    // A sheet's title must be reachable: its top inside the viewport once scrolled to the top.
    for (const el of document.querySelectorAll('.lg-sheet h3, .lg-sheet [aria-label="Close"]')) {
      const r = el.getBoundingClientRect();
      if (r.height && r.top < -1) problems.push(`above the screen: "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 40)}" top=${Math.round(r.top)}`);
    }
    for (const el of document.querySelectorAll('button, a.ld-btn, [role="radio"]')) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      // Only what can be tapped now: a control under an open sheet's scrim is not a target.
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (!hit || !(el === hit || el.contains(hit))) continue;
      if (el.closest('p, li > p')) continue;
      if (r.height < 43.5 && r.width < 43.5) problems.push(`small target ${Math.round(r.width)}×${Math.round(r.height)}: "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 30)}"`);
    }
    return problems;
  });
}

const SCREENS = [
  { name: 'support-list', url: '/chat?e2e=support' },
  { name: 'support-thread', url: '/chat?e2e=support', act: async (p) => { await p.click('[data-testid="support-tickets"] button'); await p.waitForSelector('[data-testid="support-thread"]'); } },
  { name: 'support-new-appeal', url: '/chat?e2e=support&category=appeal&community=cm_hola' },
  // Report a problem (design 282) with «See what is sent» open, then Problem sent (design 289).
  { name: 'support-problem', url: '/chat?e2e=support&category=bug', act: async (p) => { await p.waitForSelector('[data-testid="problem-report"]'); await p.getByRole('switch', { name: 'Add technical data' }).click(); await p.getByRole('button', { name: 'See what is sent' }).click(); await p.waitForSelector('[data-testid="problem-what-is-sent"]'); } },
  { name: 'support-problem-sent', url: '/chat?e2e=support&category=bug', act: async (p) => { await p.waitForSelector('[data-testid="problem-report"]'); await p.fill('[data-testid="problem-report"] textarea', 'The chat with Sara does not load after I open it.'); await p.getByRole('switch', { name: 'Add technical data' }).click(); await p.click('[data-testid="problem-report"] button[type="submit"]'); await p.waitForSelector('[data-testid="problem-sent"]'); } },
  { name: 'operator-reports', url: '/chat?e2e=operator', act: async (p) => { await p.waitForSelector('[data-testid="operator-reports"] article'); } },
  { name: 'operator-communities', url: '/chat?e2e=operator', act: async (p) => { await p.getByRole('tab', { name: 'Communities' }).click(); await p.waitForSelector('[data-testid="operator-communities"] article'); } },
  { name: 'operator-ask-sheet', url: '/chat?e2e=operator', act: async (p) => { await p.getByRole('tab', { name: 'Communities' }).click(); await p.waitForSelector('[data-testid="operator-communities"] article'); await p.locator('[data-testid="operator-communities"] article button.ld-btn--primary').first().click(); await p.waitForSelector('[role="dialog"] textarea'); } },
  { name: 'operator-suspensions', url: '/chat?e2e=operator', act: async (p) => { await p.getByRole('tab', { name: 'Suspensions' }).click(); await p.waitForSelector('[data-testid="operator-suspensions"] article'); } },
  { name: 'operator-tickets', url: '/chat?e2e=operator', act: async (p) => { await p.getByRole('tab', { name: 'Tickets' }).click(); await p.waitForSelector('[data-testid="operator-tickets"] li'); } },
  { name: 'settings-linked-devices', url: '/chat?e2e=settings', act: async (p) => {
    await p.click('[data-settings-item="profile"]');
    await p.getByText('Linked devices', { exact: true }).first().click();
    await p.waitForSelector('[data-testid="linked-count"]');
    await p.waitForTimeout(600);
  } },
  { name: 'settings-tip-token', url: '/chat?e2e=settings', act: async (p) => {
    await p.click('[data-settings-item="payments"]');
    const picker = p.getByRole('radiogroup', { name: 'Public tip token' });
    await picker.scrollIntoViewIfNeeded();
    await p.waitForTimeout(300);
  } },
];

const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const report = [];
let failed = 0;
for (const vp of VIEWPORTS) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, isMobile: vp.mobile, hasTouch: vp.mobile, colorScheme: DARK ? 'dark' : 'light' });
  for (const s of SCREENS) {
    const page = await ctx.newPage();
    await mock(page);
    let problems = [];
    try {
      await page.goto(BASE + s.url, { waitUntil: 'networkidle', timeout: 60000 });
      // Large text: the root size grows, as the system text size does; layout in px stays. Browser zoom at 200 %
      // is a narrower CSS viewport, which the 320–768 widths already cover.
      if (ZOOM !== 1) await page.evaluate((z) => { document.documentElement.style.fontSize = `${16 * z}px`; }, ZOOM);
      if (s.act) await s.act(page);
      await page.waitForTimeout(400);
      problems = await checks(page);
    } catch (e) {
      problems.push('could not open: ' + String(e.message).split('\n')[0]);
    }
    const file = `${s.name}-${vp.name}${ZOOM !== 1 ? `-zoom${ZOOM}` : ''}${DARK ? '-dark' : ''}.png`;
    await page.screenshot({ path: path.join(OUT, file), fullPage: false }).catch(() => undefined);
    report.push({ screen: s.name, viewport: vp.name, zoom: ZOOM, dark: DARK, file, problems });
    if (problems.length) failed++;
    await page.close();
  }
  await ctx.close();
}
await browser.close();
fs.writeFileSync(path.join(OUT, `report${ZOOM !== 1 ? `-zoom${ZOOM}` : ''}${DARK ? '-dark' : ''}.json`), JSON.stringify(report, null, 2));
for (const r of report.filter((x) => x.problems.length)) console.log(`✗ ${r.screen} @ ${r.viewport}: ${r.problems.join(' | ')}`);
console.log(`${report.length - failed}/${report.length} screens without problems`);
process.exit(failed ? 1 : 0);
