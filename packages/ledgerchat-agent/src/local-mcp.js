// The bridge's MCP tools over HTTP on this computer only, for the Claude Code runs that `ledgerchat-agent run`
// starts. One process keeps the one XMTP connection; each run talks to it here instead of opening its own.
//
// Locked down:
//  - binds to 127.0.0.1 only;
//  - every request must carry a random bearer token, new each time the daemon starts, given only to the
//    runs it starts (in a config file readable only by this user);
//  - the Host header must be this address, so a web page cannot reach it through DNS rebinding;
//  - no CORS headers, so browsers cannot read its answers.
import { createServer as createHttpServer } from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { createServer as createMcpServer } from './server.js';

const same = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};

export async function startLocalMcp(bridge, { port = 0, log = () => {}, permission = null } = {}) {
  const token = randomBytes(32).toString('base64url');
  let hostHeader = null;
  const http = createHttpServer(async (req, res) => {
    const deny = (code, msg) => { res.writeHead(code, { 'content-type': 'text/plain' }).end(msg); };
    if (req.headers.host !== hostHeader) return deny(403, 'wrong host');
    if (!same(req.headers.authorization ?? '', `Bearer ${token}`)) return deny(401, 'unauthorized');
    if (req.url !== '/mcp') return deny(404, 'not found');
    // Stateless: a fresh MCP server per request, all sharing the one bridge.
    const server = createMcpServer(bridge, { permission });
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    res.on('close', () => { transport.close().catch(() => {}); server.close().catch(() => {}); });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res);
    } catch (e) {
      log(`ledgerchat-agent: local MCP request failed (${e?.message ?? e})`);
      if (!res.headersSent) deny(500, 'error');
    }
  });
  // Long waits (questions wait up to 10 minutes) must not be cut by Node's default timeouts.
  http.requestTimeout = 0;
  http.headersTimeout = 60_000;
  await new Promise((resolve, reject) => { http.once('error', reject); http.listen(port, '127.0.0.1', resolve); });
  const { port: actual } = http.address();
  hostHeader = `127.0.0.1:${actual}`;
  const url = `http://${hostHeader}/mcp`;
  return {
    url,
    token,
    /** Claude Code's --mcp-config for this server. */
    mcpConfig: () => ({ mcpServers: { ledgerchat: { type: 'http', url, headers: { Authorization: `Bearer ${token}` } } } }),
    close: () => new Promise((r) => { http.closeAllConnections?.(); http.close(() => r()); }),
  };
}
