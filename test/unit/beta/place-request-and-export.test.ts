/**
 * Backend that had no screen, now wired (11 Dec 2026):
 *  - POST /api/beta/cusdc/request: one-tap request for a beta place on /beta (BetaPlaceRequest);
 *  - GET /api/user/export: GDPR art. 20 download in the history sheet (HistoryBackupSheet).
 */
import fs from 'node:fs';
import { placeRequestText } from '@/components/beta/BetaPlaceRequest';

describe('BetaPlaceRequest answers', () => {
  it('pending, approved and declined requests say what happens next', () => {
    expect(placeRequestText(200, { request: 'pending' })).toMatchObject({ ok: true, text: expect.stringMatching(/^Request sent\./) });
    expect(placeRequestText(200, { request: 'approved' })).toMatchObject({ ok: true, text: expect.stringMatching(/reserved/) });
    expect(placeRequestText(200, { request: 'declined' })).toMatchObject({ ok: false });
  });
  it('server refusals keep their own words; network failures get a plain retry message', () => {
    expect(placeRequestText(409, { error: 'The cUSDC beta is full: all 100 places are taken.' }).text).toMatch(/full/);
    expect(placeRequestText(503, { error: 'The cUSDC beta is not open.' }).text).toMatch(/not open/);
    expect(placeRequestText(401, null).text).toMatch(/Sign in/);
    expect(placeRequestText(429, null).text).toMatch(/hour/);
    expect(placeRequestText(null, null).text).toMatch(/connection/);
  });
  it('the component posts JSON to the route the server already had, and /beta shows it only when signed in', () => {
    const c = fs.readFileSync('components/beta/BetaPlaceRequest.tsx', 'utf8');
    expect(c).toMatch(/fetch\('\/api\/beta\/cusdc\/request'/);
    expect(c).toMatch(/'content-type': 'application\/json'/);
    const gate = fs.readFileSync('components/beta/BetaGateView.tsx', 'utf8');
    expect(gate).toMatch(/stage === 'join' && <BetaPlaceRequest/);
  });
  it('every answer text has a translation in the four dictionaries', () => {
    const texts = [200, 401, 429, null].flatMap((s) => [placeRequestText(s, { request: 'pending' }).text, placeRequestText(s, { request: 'approved' }).text, placeRequestText(s, { request: 'declined' }).text]);
    for (const lang of ['es', 'ru', 'de', 'zh']) {
      const d = JSON.parse(fs.readFileSync(`lib/i18n/messages/${lang}.json`, 'utf8'));
      for (const t of new Set(texts)) expect(d[t], `${lang}: ${t}`).toBeTruthy();
    }
  });
});

describe('GDPR export reachable from the interface', () => {
  it('the history sheet links the signed download', () => {
    const sheet = fs.readFileSync('components/chat/settings/HistoryBackupSheet.tsx', 'utf8');
    expect(sheet).toMatch(/href="\/api\/user\/export" download/);
  });
});
