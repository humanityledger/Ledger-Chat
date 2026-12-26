// scripts/ui/screenshots.mjs — full-page screenshots of the public surfaces,
// used by the "UI screenshots" workflow to review design changes.
//   node scripts/ui/screenshots.mjs <baseUrl> <outDir>
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const base = process.argv[2] || 'http://localhost:3100';
const out = process.argv[3] || 'shots';
fs.mkdirSync(out, { recursive: true });

const PAGES = [
  ['home', '/'],
  ['connect', '/connect'],
  // The sign-in card itself, past the human check (test builds only, components/landing/ConnectPage.tsx).
  ['connect-card', '/connect?e2e=connect'],
  ['docs', '/docs/overview'],
  ['docs-privacy', '/docs/privacy'],
  ['docs-ecosystem', '/docs/ecosystem'],
  ['docs-whitepaper', '/docs/whitepaper'],
  ['chat', '/chat'],
  ['changelog', '/docs/changelog'],
  // Designs 281, 283, 284 and 296: the live status board (incidents and the Aztec card appear only when measured).
  ['status', '/status'],
  ['hub-redirect', '/hub'],
  ['dashboard', '/dashboard'],
  ['dashboard-example', '/dashboard?example=1'],
];
const VIEWPORTS = [
  ['desktop', { width: 1440, height: 900 }],
  ['mobile', { width: 390, height: 844 }],
];

const browser = await chromium.launch();
const report = [];
for (const [vpName, viewport] of VIEWPORTS) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, reducedMotion: 'no-preference' });
  for (const [name, url] of PAGES) {
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 200)));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 200)));
    try {
      await page.goto(base + url, { waitUntil: 'networkidle', timeout: 60000 });
    } catch (e) {
      errors.push('goto: ' + String(e.message).slice(0, 160));
    }
    await page.mouse.move(viewport.width * 0.62, 260);
    await page.waitForTimeout(1500);
    // Above the fold, with the cursor over the page.
    await page.screenshot({ path: path.join(out, `${name}-${vpName}-fold.png`) });
    // The app shell scrolls inside an element, not the window: find the
    // biggest scroller, walk it once so lazy sections render, then capture
    // the middle and the end (the footer).
    const scrollTo = async (frac) => page.evaluate(async (f) => {
      const all = [document.scrollingElement, ...document.querySelectorAll('*')];
      let best = document.scrollingElement, max = 0;
      for (const el of all) {
        if (!el) continue;
        const d = el.scrollHeight - el.clientHeight;
        const st = getComputedStyle(el).overflowY;
        if (d > max && (el === document.scrollingElement || st === 'auto' || st === 'scroll')) { max = d; best = el; }
      }
      if (f === 'walk') {
        for (let y = 0; y < max; y += 700) { best.scrollTop = y; await new Promise(r => setTimeout(r, 90)); }
        return max;
      }
      best.scrollTop = Math.round(max * f);
      return max;
    }, frac);
    await scrollTo('walk');
    await scrollTo(0.5);
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(out, `${name}-${vpName}-mid.png`) });
    await scrollTo(1);
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(out, `${name}-${vpName}-end.png`) });
    // Hover the first card spotlight, if any, for the glow check.
    const glow = await page.$('[data-glow]');
    if (glow && vpName === 'desktop') {
      await glow.scrollIntoViewIfNeeded();
      const b = await glow.boundingBox();
      if (b) {
        await page.mouse.move(b.x + b.width * 0.3, b.y + Math.min(160, b.height / 2));
        await page.waitForTimeout(900);
        await page.screenshot({ path: path.join(out, `${name}-${vpName}-glow.png`) });
      }
    }
    // The live 30-second film: capture three chapters as the visitor sees them.
    const film = name === 'home' ? await page.$('#film') : null;
    if (film) {
      await film.scrollIntoViewIfNeeded();
      for (const [i, tag] of [[0, 'messages'], [1, 'pay'], [2, 'agreement']]) {
        const tabs = await page.$$('#film [role="tab"]');
        if (vpName === 'desktop' && tabs[i]) await tabs[i].click();
        await page.waitForTimeout(3600);
        await film.screenshot({ path: path.join(out, `film-${tag}-${vpName}.png`) });
        if (vpName !== 'desktop') break;
      }
    }
    // Immersive landing: every pinned scene at 0, 50 and 100 % of its run, with the progress the
    // page computed, so a scene that does not advance shows up in the report.
    // The page may scroll inside an element (on "/" the layout scrolls <main>): find it once.
    const SCROLLER = `(() => { for (let n = document.querySelector('[data-scene]')?.parentElement; n && n !== document.body; n = n.parentElement) { const o = getComputedStyle(n).overflowY; if (o === 'auto' || o === 'scroll') return n; } return document.scrollingElement; })()`;
    const scenes = name === 'home' ? await page.evaluate(`(() => { const sc = ${SCROLLER}; const o = sc.getBoundingClientRect().top; return { vh: sc.clientHeight, list: [...document.querySelectorAll('[data-scene]')].map((e) => { const r = e.getBoundingClientRect(); return { top: r.top - o + sc.scrollTop, height: r.height, label: e.getAttribute('aria-label') || '' }; }) }; })()`) : { vh: 0, list: [] };
    const sceneReport = [];
    for (const [i, sc] of scenes.list.entries()) {
      for (const f of [0, 0.5, 1]) {
        const y = Math.round(sc.top + Math.max(0, sc.height - scenes.vh) * f);
        await page.evaluate(`(${SCROLLER}).scrollTop = ${y}`);
        await page.waitForTimeout(500);
        const p = await page.$$eval('[data-scene]', (els, k) => els[k]?.style.getPropertyValue('--p') ?? '', i);
        const at = await page.evaluate(`Math.round((${SCROLLER}).scrollTop)`);
        sceneReport.push({ scene: sc.label, f, p, y, at });
        await page.screenshot({ path: path.join(out, `scene-${String(i + 1).padStart(2, '0')}-${Math.round(f * 100)}-${vpName}.png`) });
      }
    }
    // The landing's static sections, each from its heading.
    for (const id of name === 'home' ? ['features-title', 'spec-title', 'protects-title', 'open-title', 'devices-title'] : []) {
      const h = await page.$(`#${id}`);
      if (!h) continue;
      await page.evaluate(`document.getElementById('${id}').scrollIntoView({ block: 'start' })`);
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(out, `section-${id.replace('-title', '')}-${vpName}.png`) });
    }
    // The world in dots, centred, then with the pointer on Europe (the hover state).
    if (name === 'home' && (await page.$('canvas[aria-label^="Map of the world"]'))) {
      await page.evaluate(`document.querySelector('canvas[aria-label^="Map of the world"]').scrollIntoView({ block: 'center' })`);
      await page.waitForTimeout(1200);
      await page.screenshot({ path: path.join(out, `section-map-${vpName}.png`) });
      const mapInfo = await page.evaluate(`(() => { const c = document.querySelector('canvas[aria-label^="Map of the world"]'); const r = c.getBoundingClientRect(); return { dots: c.dataset.dots ?? 'none', w: c.width, h: c.height, box: [Math.round(r.width), Math.round(r.height)] }; })()`);
      console.log('[map]', vpName, JSON.stringify(mapInfo));
      const b = await page.evaluate(`(() => { const r = document.querySelector('canvas[aria-label^="Map of the world"]').getBoundingClientRect(); return { x: r.x + r.width * 0.52, y: r.y + r.height * 0.28 }; })()`);
      await page.mouse.move(b.x, b.y, { steps: 6 });
      await page.waitForTimeout(600);
      await page.screenshot({ path: path.join(out, `section-map-hover-${vpName}.png`) });
    }
    const started = name === 'home' ? await page.evaluate(() => document.querySelector('[data-scenes]')?.getAttribute('data-scenes') ?? 'not started') : undefined;
    report.push({ page: name, viewport: vpName, finalUrl: page.url(), errors, ...(sceneReport.length ? { started, scenes: sceneReport } : {}) });
    await page.close();
  }
  await ctx.close();
}
// The chat list and a conversation from fixtures (components/chat/e2e/ChatListHarness.tsx), for the
// design pass of 040–103. Served only by builds with NEXT_PUBLIC_E2E_HARNESS=1 (ui-shots.yml sets it);
// elsewhere /chat?e2e=… is the normal chat and these shots show the sign-in.
const HARNESS = [
  ['harness-chatlist', '/chat?e2e=chatlist'],
  ['harness-chatlist-empty', '/chat?e2e=chatlist&state=empty'],
  ['harness-chatlist-loading', '/chat?e2e=chatlist&state=loading'],
  ['harness-chatlist-archived', '/chat?e2e=chatlist&state=archived'],
  ['harness-chatlist-contacts', '/chat?e2e=chatlist&state=contacts'],
  // Design 049: «Scan a code» (no camera in the runner: its error state).
  ['harness-chatlist-scan', '/chat?e2e=chatlist&state=scan'],
  // Design 196: communities in common with someone who asked to talk to you.
  ['harness-chatlist-in-common', '/chat?e2e=chatlist&state=in-common'],
  ['harness-chatlist-search', '/chat?e2e=chatlist&q=planos'],
  ['harness-chatlist-search-empty', '/chat?e2e=chatlist&q=presupuesto%20obra'],
  ['harness-chatlist-stories', '/chat?e2e=chatlist&state=stories'],
  ['harness-chatlist-select', '/chat?e2e=chatlist&state=select'],
  ['harness-chatlist-folders', '/chat?e2e=chatlist&state=folders'],
  ['harness-chatlist-folder-edit', '/chat?e2e=chatlist&state=folder-edit'],
  // Design 030: a new device opening its chats, in the content column (seen at 1440).
  ['harness-chatlist-first-sync', '/chat?e2e=chatlist&state=first-sync'],
  ['harness-chatlist-first-sync-partial', '/chat?e2e=chatlist&state=first-sync-partial'],
  // Design 037: a computer linked from another of your devices.
  ['harness-chatlist-new-device', '/chat?e2e=chatlist&state=new-device'],
  // Design 054: «New chat», a sheet of its own (contacts, Message …, Search Ledger Chat, New community, Scan a code).
  ['harness-chatlist-new-chat', '/chat?e2e=chatlist&state=new-chat'],
  ['harness-conversation', '/chat?e2e=conversation'],
  ['harness-conversation-typing', '/chat?e2e=conversation&state=typing'],
  ['harness-conversation-media', '/chat?e2e=conversation&state=media'],
  ['harness-conversation-viewer', '/chat?e2e=conversation&state=viewer'],
  ['harness-conversation-devices', '/chat?e2e=conversation&state=devices'],
  ['harness-conversation-same-person', '/chat?e2e=conversation&person=unconfirmed'],
  ['harness-conversation-same-person-passport', '/chat?e2e=conversation&person=passport'],
  ['harness-conversation-same-person-otherdoc', '/chat?e2e=conversation&person=otherdoc'],
  ['harness-same-person-passport-link', '/chat?e2e=conversation&sheet=passport'],
  ['harness-conversation-same-person-pay', '/chat?e2e=conversation&person=unconfirmed&sheet=pay'],
  ['harness-conversation-story-reply', '/chat?e2e=conversation&state=story'],
  // Design 230: a dark chat theme reaches the conversation's bar.
  ['harness-conversation-dark-theme', '/chat?e2e=conversation&theme=ink'],
];
const HARNESS_VIEWPORTS = [
  ['390x844', { width: 390, height: 844 }],
  ['412x915', { width: 412, height: 915 }],
  ['1440x900', { width: 1440, height: 900 }],
];
for (const scheme of ['light', 'dark']) {
  for (const [vpName, viewport] of HARNESS_VIEWPORTS) {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: vpName === '1440x900' ? 1 : 2, colorScheme: scheme, reducedMotion: 'reduce' });
    for (const [name, url] of HARNESS) {
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 200)));
      try {
        await page.goto(base + url, { waitUntil: 'networkidle', timeout: 60000 });
        await page.waitForSelector('[data-harness-ready]', { timeout: 15000 }).catch(() => errors.push('harness not mounted'));
        await page.waitForTimeout(800);
        await page.screenshot({ path: path.join(out, `${name}-${vpName}-${scheme}.png`) });
        // The Unread filter on the list (one state of 042).
        if (name === 'harness-chatlist') {
          const unread = page.getByRole('button', { name: /^Unread$/ });
          if (await unread.count()) {
            await unread.first().click();
            await page.waitForTimeout(300);
            await page.screenshot({ path: path.join(out, `${name}-unread-${vpName}-${scheme}.png`) });
          }
        }
      } catch (e) {
        errors.push('goto: ' + String(e.message).slice(0, 160));
      }
      report.push({ page: name, viewport: `${vpName}-${scheme}`, finalUrl: page.url(), errors });
      await page.close();
    }
    await ctx.close();
  }
}

// The sheets over a conversation (components/chat/e2e/ChatSheetsHarness.tsx), phone size, light and dark.
const HARNESS_SHEETS = ['ask-agent', 'burn', 'safety', 'saved', 'schedule', 'search', 'notes', 'contact', 'files', 'links', 'report', 'report-account', 'revoke', 'forward', 'photo-edit', 'camera', 'call-incoming', 'call-outgoing', 'call-live', 'call-poor', 'call-waiting', 'backup', 'restore', 'aztec-node', 'relay', 'muted', 'notify-exceptions', 'export-chat', 'article', 'article-editor', 'story', 'story-mute', 'story-archive', 'story-replies', 'thread', 'meeting', 'call-ended', 'call-failed', 'call-sharing', 'call-desktop', 'call-minimised', 'call-minimised-open'];
for (const scheme of ['light', 'dark']) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: scheme, reducedMotion: 'reduce' });
  for (const sheet of HARNESS_SHEETS) {
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 200)));
    try {
      await page.goto(`${base}/chat?e2e=conversation&sheet=${sheet}`, { waitUntil: 'networkidle', timeout: 60000 });
      await page.waitForSelector('[data-harness-ready]', { timeout: 15000 }).catch(() => errors.push('harness not mounted'));
      await page.waitForTimeout(900);
      await page.screenshot({ path: path.join(out, `harness-sheet-${sheet}-390x844-${scheme}.png`) });
    } catch (e) {
      errors.push('goto: ' + String(e.message).slice(0, 160));
    }
    report.push({ page: `harness-sheet-${sheet}`, viewport: `390x844-${scheme}`, finalUrl: page.url(), errors });
    await page.close();
  }
  await ctx.close();
}

// Designs 094, 095 and 157 are desktop boards: the same three sheets at 1440 × 900, light and dark.
const DESKTOP_SHEETS = ['article', 'article-editor', 'story'];
for (const scheme of ['light', 'dark']) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, colorScheme: scheme, reducedMotion: 'reduce' });
  for (const sheet of DESKTOP_SHEETS) {
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 200)));
    try {
      await page.goto(`${base}/chat?e2e=conversation&sheet=${sheet}`, { waitUntil: 'networkidle', timeout: 60000 });
      await page.waitForSelector('[data-harness-ready]', { timeout: 15000 }).catch(() => errors.push('harness not mounted'));
      await page.waitForTimeout(900);
      await page.screenshot({ path: path.join(out, `harness-sheet-${sheet}-1440x900-${scheme}.png`) });
    } catch (e) {
      errors.push('goto: ' + String(e.message).slice(0, 160));
    }
    report.push({ page: `harness-sheet-${sheet}`, viewport: `1440x900-${scheme}`, finalUrl: page.url(), errors });
    await page.close();
  }
  await ctx.close();
}

// Every Settings section from the settings harness (?e2e=settings), phone size, for 199–224.
// «Help» and «Support» are links to a page of their own, not sections: /status has its picture above.
const SETTINGS_SECTIONS = ['profile', 'identity', 'security', 'privacy', 'agents', 'guides', 'chat', 'notifications', 'calls', 'storage', 'payments', 'about'];
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
  for (const id of SETTINGS_SECTIONS) {
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 200)));
    try {
      await page.goto(`${base}/chat?e2e=settings`, { waitUntil: 'networkidle', timeout: 60000 });
      await page.click(`[data-settings-item="${id}"]`, { timeout: 10000 });
      await page.waitForTimeout(700);
      await page.screenshot({ path: path.join(out, `harness-settings-${id}-390x844.png`) });
      // Security › Last accesses (design 212). Without a session the harness shows its error state.
      if (id === 'security') {
        await page.getByRole('button', { name: /^Last accesses/ }).first().click({ timeout: 10000 });
        await page.waitForTimeout(700);
        await page.screenshot({ path: path.join(out, `harness-settings-last-access-390x844.png`) });
      }
      // Profile and devices › Who sees what (design 220): what our server can and cannot read.
      if (id === 'profile') {
        await page.getByRole('button', { name: /^Who sees what/ }).first().click({ timeout: 10000 });
        await page.waitForTimeout(700);
        await page.screenshot({ path: path.join(out, `harness-settings-server-sees-390x844.png`) });
      }
      // Help articles (design 288): one article, then No, which shows the way to Support and reports.
      if (id === 'guides') {
        await page.click('[data-help-article="messages-not-arriving"]', { timeout: 10000 });
        await page.getByRole('button', { name: /^No$/ }).first().click({ timeout: 10000 });
        await page.waitForSelector('[data-testid="help-article-support"]', { timeout: 10000 });
        await page.screenshot({ path: path.join(out, `harness-settings-help-article-390x844.png`) });
      }
      // Chat appearance › Accessibility (design 221), then More contrast switched on (design 232).
      if (id === 'chat') {
        await page.getByRole('button', { name: /^Accessibility/ }).first().click({ timeout: 10000 });
        await page.waitForSelector('[data-testid="settings-accessibility"]', { timeout: 10000 });
        await page.screenshot({ path: path.join(out, `harness-settings-accessibility-390x844.png`) });
        await page.click('[data-testid="open-contrast"]', { timeout: 10000 });
        await page.getByRole('switch', { name: 'More contrast' }).click({ timeout: 10000 });
        await page.waitForTimeout(300);
        await page.screenshot({ path: path.join(out, `harness-settings-contrast-390x844.png`) });
        // Chat appearance › Emoji (design 234): the device's own, then Twemoji from our site.
        await page.goto(`${base}/chat?e2e=settings`, { waitUntil: 'networkidle', timeout: 60000 });
        await page.click(`[data-settings-item="chat"]`, { timeout: 10000 });
        await page.getByRole('button', { name: /^Emoji/ }).first().click({ timeout: 10000 });
        await page.waitForSelector('[data-testid="settings-emoji"]', { timeout: 10000 });
        await page.screenshot({ path: path.join(out, `harness-settings-emoji-390x844.png`) });
        await page.getByRole('radio', { name: /^Twemoji/ }).click({ timeout: 10000 });
        await page.waitForSelector('[data-testid="emoji-preview"][data-emoji-style="app"]', { timeout: 10000 });
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(300);
        await page.screenshot({ path: path.join(out, `harness-settings-emoji-app-390x844.png`) });
      }
      // About › What's new (design 048): the newest releases of the changelog, English, no request.
      if (id === 'about') {
        await page.getByRole('button', { name: /^What's new/ }).first().click({ timeout: 10000 });
        await page.waitForSelector('[data-testid="settings-whats-new"] section', { timeout: 10000 });
        await page.screenshot({ path: path.join(out, `harness-settings-whats-new-390x844.png`) });
        // About › Open source licences (design 224): the list written by `npm run build` (prebuild).
        await page.getByRole('button', { name: 'Back to About Ledger Chat' }).first().click({ timeout: 10000 });
        await page.getByRole('button', { name: /^Open source licences/ }).first().click({ timeout: 10000 });
        await page.waitForSelector('[data-testid="licenses-list"], [data-testid="settings-licenses"] .ld-note', { timeout: 10000 });
        await page.screenshot({ path: path.join(out, `harness-settings-licenses-390x844.png`) });
      }
    } catch (e) {
      errors.push(String(e.message).slice(0, 160));
    }
    report.push({ page: `harness-settings-${id}`, viewport: '390x844', finalUrl: page.url(), errors });
    await page.close();
  }
  await ctx.close();
}

// Design 210: Settings on a computer (two panes, the section title on the left) at 1440 × 900.
// Design 233: text at 200 %. A browser zoomed to 200 % lays a 390 px phone out in 195 CSS px, so the
// same page at 195 × 422 and scale 4 is that zoom: the list, then Privacy with its values.
for (const [label, viewport, scale] of [['1440x900', { width: 1440, height: 900 }, 1], ['390x844-zoom200', { width: 195, height: 422 }, 4]]) {
  for (const scheme of ['light', 'dark']) {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: scale, colorScheme: scheme, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 200)));
    try {
      await page.goto(`${base}/chat?e2e=settings`, { waitUntil: 'networkidle', timeout: 60000 });
      if (label !== '1440x900') await page.screenshot({ path: path.join(out, `harness-settings-list-${label}-${scheme}.png`) });
      await page.click('[data-settings-item="privacy"]', { timeout: 10000 });
      await page.waitForTimeout(700);
      await page.screenshot({ path: path.join(out, `harness-settings-privacy-${label}-${scheme}.png`) });
    } catch (e) {
      errors.push(String(e.message).slice(0, 160));
    }
    report.push({ page: 'harness-settings-210-233', viewport: `${label}-${scheme}`, finalUrl: page.url(), errors });
    await ctx.close();
  }
}

// A group chat from fixtures (components/chat/e2e/GroupHarness.tsx), designs 106 and 107: the
// conversation (at 1440 with its details column) and the group's info sheet, light and dark.
const GROUP_VIEWS = [['harness-group', '/chat?e2e=group'], ['harness-group-info', '/chat?e2e=group&view=info']];
for (const scheme of ['light', 'dark']) {
  for (const [vpName, viewport] of HARNESS_VIEWPORTS) {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: vpName === '1440x900' ? 1 : 2, colorScheme: scheme, reducedMotion: 'reduce' });
    for (const [name, url] of GROUP_VIEWS) {
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 200)));
      try {
        await page.goto(base + url, { waitUntil: 'networkidle', timeout: 60000 });
        await page.waitForSelector('[data-harness-ready]', { timeout: 15000 }).catch(() => errors.push('harness not mounted'));
        await page.waitForTimeout(800);
        await page.screenshot({ path: path.join(out, `${name}-${vpName}-${scheme}.png`) });
      } catch (e) {
        errors.push('goto: ' + String(e.message).slice(0, 160));
      }
      report.push({ page: name, viewport: `${vpName}-${scheme}`, finalUrl: page.url(), errors });
      await page.close();
    }
    await ctx.close();
  }
}

// Creating a community and asking to join one (components/chat/e2e/CommunitiesHarness.tsx),
// designs 119, 131, 130 and 134, light and dark.
const COMMUNITY_VIEWS = [
  ['harness-community-create', '/chat?e2e=communities'],
  ['harness-community-create-channels', '/chat?e2e=communities&view=create-channels'],
  ['harness-community-channels', '/chat?e2e=communities&view=channels'],
  ['harness-community-request-sent', '/chat?e2e=communities&view=request-sent'],
  ['harness-community-manage', '/chat?e2e=communities&view=manage'],
  ['harness-community-members', '/chat?e2e=communities&view=members'],
  ['harness-community-member', '/chat?e2e=communities&view=member'],
  ['harness-community-reader', '/chat?e2e=communities&view=reader'],
  ['harness-community-invites', '/chat?e2e=communities&view=invites'],
  // Design 135: Manage › Rules (a pinned post of the owner), with the editor.
  ['harness-community-rules', '/chat?e2e=communities&view=rules'],
];
for (const scheme of ['light', 'dark']) {
  for (const [vpName, viewport] of HARNESS_VIEWPORTS) {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: vpName === '1440x900' ? 1 : 2, colorScheme: scheme, reducedMotion: 'reduce' });
    for (const [name, url] of COMMUNITY_VIEWS) {
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 200)));
      try {
        await page.goto(base + url, { waitUntil: 'networkidle', timeout: 60000 });
        await page.waitForSelector('[data-harness-ready]', { timeout: 15000 }).catch(() => errors.push('harness not mounted'));
        await page.waitForTimeout(800);
        await page.screenshot({ path: path.join(out, `${name}-${vpName}-${scheme}.png`) });
      } catch (e) {
        errors.push('goto: ' + String(e.message).slice(0, 160));
      }
      report.push({ page: name, viewport: `${vpName}-${scheme}`, finalUrl: page.url(), errors });
      await page.close();
    }
    await ctx.close();
  }
}

// Report a problem (design 282) with «See what is sent» open, and Problem sent (design 289), in Support
// (components/support/ProblemReport.tsx), light and dark. The tickets API is answered here (page.route).
for (const scheme of ['light', 'dark']) {
  for (const [vpName, viewport] of HARNESS_VIEWPORTS) {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: vpName === '1440x900' ? 1 : 2, colorScheme: scheme, reducedMotion: 'reduce' });
    for (const name of ['harness-support-problem', 'harness-support-problem-sent']) {
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 200)));
      await page.route('**/api/support/tickets', (route) => route.fulfill({
        status: route.request().method() === 'POST' ? 201 : 200,
        contentType: 'application/json',
        body: JSON.stringify(route.request().method() === 'POST' ? { ticket: { id: 't-problem', ref: 'LC-7KQ2MX' } } : { tickets: [] }),
      }));
      try {
        await page.goto(base + '/chat?e2e=support&category=bug', { waitUntil: 'networkidle', timeout: 60000 });
        await page.waitForSelector('[data-testid="problem-report"]', { timeout: 15000 });
        await page.getByRole('switch', { name: 'Add technical data' }).click();
        if (name === 'harness-support-problem') {
          await page.getByRole('button', { name: 'See what is sent' }).click();
          await page.waitForSelector('[data-testid="problem-what-is-sent"]', { timeout: 10000 });
        } else {
          await page.fill('[data-testid="problem-report"] textarea', 'The chat with Sara does not load after I open it.');
          await page.click('[data-testid="problem-report"] button[type="submit"]');
          await page.waitForSelector('[data-testid="problem-sent"]', { timeout: 10000 });
        }
        await page.waitForTimeout(300);
        await page.screenshot({ path: path.join(out, `${name}-${vpName}-${scheme}.png`) });
      } catch (e) {
        errors.push('goto: ' + String(e.message).slice(0, 160));
      }
      report.push({ page: name, viewport: `${vpName}-${scheme}`, finalUrl: page.url(), errors });
      await page.close();
    }
    await ctx.close();
  }
}

// The same surfaces in each language (hl_locale cookie, lib/i18n/locales.ts), above the fold.
const host = new URL(base).hostname;
for (const locale of ['es', 'ru', 'de', 'zh']) {
  for (const [vpName, viewport] of VIEWPORTS) {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: vpName === 'mobile' ? 2 : 1 });
    await ctx.addCookies([{ name: 'hl_locale', value: locale, domain: host, path: '/' }]);
    for (const [name, url] of [['home', '/'], ['connect', '/connect'], ['connect-card', '/connect?e2e=connect'], ['docs', '/docs/overview'], ['diagrams', '/docs/diagrams-system']]) {
      const page = await ctx.newPage();
      try {
        await page.goto(base + url, { waitUntil: 'networkidle', timeout: 60000 });
        await page.waitForTimeout(1500);
        await page.screenshot({ path: path.join(out, `${locale}-${name}-${vpName}-fold.png`) });
      } catch (e) {
        report.push({ page: `${locale}-${name}`, viewport: vpName, errors: [String(e.message).slice(0, 160)] });
      }
      await page.close();
    }
    await ctx.close();
  }
}

await browser.close();
fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
