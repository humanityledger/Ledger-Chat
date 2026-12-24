/** 24 Dec 2026: every notification failed in production because this module was not installed. */
import { expect, it } from 'vitest';
import fs from 'node:fs';
import { loadWebPush } from '@/lib/push/web-push';

it('the module is a dependency, really loads, and is left to Node by the bundler', async () => {
  const api = await loadWebPush();
  const { publicKey, privateKey } = api.generateVAPIDKeys();
  expect(() => api.setVapidDetails('mailto:contact@ledgerchat.org', publicKey, privateKey)).not.toThrow();
  expect(JSON.parse(fs.readFileSync('package.json', 'utf8')).dependencies['web-push']).toBeTruthy();
  const next = fs.readFileSync('next.config.js', 'utf8');
  expect(next).toMatch(/serverExternalPackages: \[\s*'web-push'/);
  expect(next).not.toMatch(/'web-push': false/);
});
