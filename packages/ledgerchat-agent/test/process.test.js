// The real binary, spoken to over stdio by the real MCP client. No network: tools are listed, nothing is sent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const BIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'ledgerchat-agent.js');

test('binary: init, whoami, and an MCP session over stdio', async () => {
  const home = join(mkdtempSync(join(tmpdir(), 'lca-')), 'home');
  const env = { ...process.env, LEDGERCHAT_HOME: home };
  const init = spawnSync(process.execPath, [BIN, 'init'], { env, encoding: 'utf8' });
  assert.equal(init.status, 0, init.stderr);
  const address = init.stdout.match(/Agent address: (0x[0-9a-f]{40})/)[1];
  assert.equal(spawnSync(process.execPath, [BIN, 'whoami'], { env, encoding: 'utf8' }).stdout.trim(), address);
  assert.equal(spawnSync(process.execPath, [BIN, 'init'], { env, encoding: 'utf8' }).status, 2);
  assert.equal(spawnSync(process.execPath, [BIN, 'serve'], { env, encoding: 'utf8' }).status, 2);

  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [BIN, 'serve'],
    env: { ...env, LEDGERCHAT_NETWORK: 'self-hosted', LEDGERCHAT_OWNER: '0x' + 'ab'.repeat(20), LEDGERCHAT_AGENT_KEY: 'lca_' + 'x'.repeat(40), LEDGERCHAT_APP_URL: 'http://localhost:9', LEDGERCHAT_BACKEND_URL: 'http://localhost:9' },
    stderr: 'pipe',
  });
  const client = new Client({ name: 'test', version: '0' });
  await client.connect(transport);
  const tools = (await client.listTools()).tools.map((t) => t.name).sort();
  assert.deepEqual(tools, ['ledgerchat_ask', 'ledgerchat_check', 'ledgerchat_notify', 'ledgerchat_read_messages', 'ledgerchat_request_approval', 'ledgerchat_status', 'ledgerchat_withdraw']);
  const r = await client.callTool({ name: 'ledgerchat_status', arguments: {} });
  assert.equal(r.isError, undefined, 'status answers even when Ledger Chat cannot be reached');
  assert.equal(r.structuredContent.connected, false);
  assert.match(r.structuredContent.lastError, /backend|UNREACHABLE|credential/);
  assert.doesNotMatch(r.structuredContent.lastError, /storage label/, 'the XMTP storage label must be accepted by the SDK');
  const n = await client.callTool({ name: 'ledgerchat_notify', arguments: { text: 'hi' } });
  assert.equal(n.isError, true, 'no backend here, so sending must fail cleanly, not crash');
  assert.match(n.content[0].text, /NOT_CONNECTED/);
  await client.close();
});
