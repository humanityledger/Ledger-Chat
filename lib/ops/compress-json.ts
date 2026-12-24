/**
 * lib/ops/compress-json.ts (server only): what our APIs answer travels compressed (24 Dec 2026).
 *
 * Next.js 15.5 copies the headers of a route with `appendHeader`, so the Content-Type becomes a list of one, and its own
 * compressor (the `compression` package), which expects a text, takes it for something that cannot be compressed. Pages
 * were compressed; no API was. Here a list of one is read as the text it holds, and only for JSON: an event stream must
 * go out line by line, and files are compressed already.
 */
import { ServerResponse } from 'node:http';

let done = false;
export function readJsonTypeAsText(proto: Pick<ServerResponse, 'getHeader'> = ServerResponse.prototype): void {
  if (proto === ServerResponse.prototype) { if (done) return; done = true; }
  const raw = proto.getHeader;
  proto.getHeader = function getHeader(this: ServerResponse, name: string) {
    const v = raw.call(this, name);
    return Array.isArray(v) && v.length === 1 && /^content-type$/i.test(name) && /^application\/json\b/i.test(v[0]) ? v[0] : v;
  };
}
