/**
 * scripts/xmtp/lab/old-network.mjs — today's message network in miniature, for the lab only (25 Dec 2026).
 *
 * The SDK this app ships (@xmtp/browser-sdk 5.2.0) talks gRPC-Web to the network of XMTP Labs, which closes on
 * 1 February 2027. This answers the ten methods that two people need to write to each other, from memory and
 * on 127.0.0.1: identities, key packages, invitations and messages. Nothing leaves the computer, no real account
 * is used, and it goes on working after that date, so what the app does with an old history can still be tested.
 *
 * It keeps every byte as it came and checks nothing: it is a stand-in to produce histories, not a server.
 */

/* ── The little protobuf it needs ─────────────────────────────────────────────────────────────────── */
const varint = (v) => { const out = []; let n = BigInt(v); do { out.push(Number(n & 0x7fn) | (n > 0x7fn ? 0x80 : 0)); n >>= 7n; } while (n); return Buffer.from(out); };
export const bytes = (n, b) => Buffer.concat([varint((n << 3) | 2), varint(b.length), Buffer.from(b)]);
export const number = (n, v) => Buffer.concat([varint(n << 3), varint(v)]);
/** The fields of a message, in order: [number, value], where value is a Buffer or a bigint. */
export function fields(buf) {
  const out = [];
  let i = 0;
  const read = () => { let shift = 0n, v = 0n; for (;;) { const b = buf[i++]; v |= BigInt(b & 0x7f) << shift; if (!(b & 0x80)) return v; shift += 7n; } };
  while (i < buf.length) {
    const tag = Number(read()), wire = tag & 7, n = tag >> 3;
    if (wire === 0) out.push([n, read()]);
    else if (wire === 2) { const len = Number(read()); out.push([n, buf.subarray(i, i + len)]); i += len; }
    else if (wire === 1) { out.push([n, buf.subarray(i, i + 8)]); i += 8; }
    else if (wire === 5) { out.push([n, buf.subarray(i, i + 4)]); i += 4; }
    else throw new Error(`protobuf wire type ${wire}`);
  }
  return out;
}
const all = (buf, n) => fields(buf).filter(([k]) => k === n).map(([, v]) => v);
const one = (buf, n) => all(buf, n)[0];

/** gRPC-Web: one message, then "all well". */
export function grpcWeb(message) {
  const frame = (flag, b) => { const h = Buffer.alloc(5); h[0] = flag; h.writeUInt32BE(b.length, 1); return Buffer.concat([h, b]); };
  return Buffer.concat([frame(0, message), frame(0x80, Buffer.from('grpc-status:0\r\n'))]);
}

/** The group an MLS message is for: version (2), wire format (2), then the length-prefixed group id. */
const groupOf = (mls) => mls.subarray(5, 5 + mls[4]).toString('hex');

export function oldNetwork() {
  const inboxOf = new Map();      // address → inbox id
  const updates = new Map();      // inbox id → identity updates, as they came
  const keyPackages = new Map();  // installation key → key package
  const messages = new Map();     // group id → [{ id, at, v1 }]
  const welcomes = new Map();     // installation key → [{ id, at, body, pointer }]
  const seen = new Map();         // method → times asked
  let clock = 1n;
  let up = true;
  const next = () => ({ id: clock++, at: BigInt(Date.now()) * 1_000_000n + clock });
  const push = (map, key, value) => { if (!map.has(key)) map.set(key, []); map.get(key).push(value); };
  /** Everything after the cursor, with the paging the engine sends back untouched. */
  const page = (list, paging, write) => {
    const cursor = paging ? (one(paging, 3) ?? 0n) : 0n;
    const newestFirst = paging && one(paging, 1) === 2n;
    const limit = Number((paging && one(paging, 2)) || 100n) || 100;
    const rows = (newestFirst ? [...list].reverse().filter((m) => !cursor || m.id < cursor) : list.filter((m) => m.id > cursor)).slice(0, limit);
    const last = rows.length === limit ? rows[rows.length - 1].id : 0n;
    return Buffer.concat([...rows.map((m) => bytes(1, write(m))), bytes(2, Buffer.concat([number(1, newestFirst ? 2 : 1), number(2, limit), number(3, last)]))]);
  };

  const methods = {
    GetInboxIds: (b) => Buffer.concat(all(b, 1).map((r) => {
      const address = one(r, 1).toString();
      const inbox = inboxOf.get(address.toLowerCase());
      return bytes(1, Buffer.concat([bytes(1, Buffer.from(address)), ...(inbox ? [bytes(2, Buffer.from(inbox))] : []), number(3, one(r, 2) ?? 1n)]));
    })),
    PublishIdentityUpdate: (b) => {
      const update = one(b, 1);
      const inbox = one(update, 3)?.toString().match(/^[0-9a-f]{64}$/)?.[0] ?? update.toString('latin1').match(/[0-9a-f]{64}/)[0];
      push(updates, inbox, { ...next(), update });
      for (const address of update.toString('latin1').match(/0x[0-9a-f]{40}/gi) ?? []) if (!inboxOf.has(address.toLowerCase())) inboxOf.set(address.toLowerCase(), inbox);
      return Buffer.alloc(0);
    },
    GetIdentityUpdates: (b) => Buffer.concat(all(b, 1).map((r) => {
      const inbox = one(r, 1).toString(), from = one(r, 2) ?? 0n;
      const rows = (updates.get(inbox) ?? []).filter((u) => u.id > from);
      return bytes(1, Buffer.concat([bytes(1, Buffer.from(inbox)), ...rows.map((u) => bytes(2, Buffer.concat([number(1, u.id), number(2, u.at), bytes(3, u.update)])))]));
    })),
    UploadKeyPackage: (b, at) => { keyPackages.set(at.installation, one(one(b, 1), 1)); return Buffer.alloc(0); },
    // The network finds the installation key inside the key package. Here: the package that contains it.
    FetchKeyPackages: (b) => Buffer.concat(all(b, 1).map((key) => {
      const found = [...uploaded].reverse().find((p) => p.includes(key));
      return bytes(1, found ? bytes(1, found) : Buffer.alloc(0));
    })),
    SendGroupMessages: (b) => {
      for (const m of all(b, 1)) { const v1 = one(m, 1), data = one(v1, 1); push(messages, groupOf(data), { ...next(), group: data.subarray(5, 5 + data[4]), data, hmac: one(v1, 2), push: one(v1, 3) }); }
      return Buffer.alloc(0);
    },
    QueryGroupMessages: (b) => page(messages.get(one(b, 1).toString('hex')) ?? [], one(b, 2), (m) => bytes(1, Buffer.concat([
      number(1, m.id), number(2, m.at), bytes(3, m.group), bytes(4, m.data), ...(m.hmac ? [bytes(5, m.hmac)] : []), ...(m.push ? [number(6, m.push)] : []),
    ]))),
    SendWelcomeMessages: (b) => {
      for (const m of all(b, 1)) {
        const [kind, body] = fields(m)[0];
        push(welcomes, one(body, 1).toString('hex'), { ...next(), kind, body });
      }
      return Buffer.alloc(0);
    },
    QueryWelcomeMessages: (b) => page(welcomes.get(one(b, 1).toString('hex')) ?? [], one(b, 2), (m) => {
      const part = [number(1, m.id), number(2, m.at), bytes(3, one(m.body, 1)), bytes(4, one(m.body, 2)), ...(one(m.body, 3) ? [bytes(5, one(m.body, 3))] : []), // several devices at once: one invitation without this key, and a pointer to it for each
      number(6, one(m.body, 4) ?? 0n)];
      const metadata = one(m.body, 7) ?? one(m.body, 5);
      if (m.kind === 1 && metadata) part.push(bytes(7, metadata));
      return bytes(m.kind, Buffer.concat(part));
    }),
  };
  const uploaded = [];
  methods.UploadKeyPackage = (b) => { uploaded.push(Buffer.from(one(one(b, 1), 1))); return Buffer.alloc(0); };
  methods.RegisterInstallation = methods.UploadKeyPackage;

  return {
    /** Answers a gRPC-Web request. Methods it does not know get an empty answer, and are listed in `seen`. */
    handle(url, body) {
      const method = url.split('/').pop();
      seen.set(method, (seen.get(method) ?? 0) + 1);
      if (!up) return null;
      const known = methods[method];
      return grpcWeb(known ? known(body.subarray(5, 5 + body.readUInt32BE(1))) : Buffer.alloc(0));
    },
    /** false: the network is gone, as after 1 February 2027. */
    set up(v) { up = v; },
    get up() { return up; },
    seen,
    count: () => [...messages.values()].reduce((n, l) => n + l.length, 0),
  };
}
