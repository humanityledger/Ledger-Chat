// A small QR encoder for one job: showing a link of up to 53 bytes in the terminal (version 3, level L,
// byte mode, one block). Written here so the package needs no extra dependency; test/link.test.js pins
// a matrix that OpenCV read back, and longer texts return null (only the code is shown then).
const SIZE = 29, DATA = 55, EC = 15;
export const QR_MAX_BYTES = 53;

const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x = (x << 1) ^ (x & 128 ? 0x11d : 0); }
for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

function errorCorrection(data) {
  let gen = [1];
  for (let i = 0; i < EC; i++) { const next = new Array(gen.length + 1).fill(0); gen.forEach((g, j) => { next[j] ^= g; next[j + 1] ^= mul(g, EXP[i]); }); gen = next; }
  const rem = [...data, ...new Array(EC).fill(0)];
  for (let i = 0; i < data.length; i++) { const f = rem[i]; if (f) gen.forEach((g, j) => { rem[i + j] ^= mul(g, f); }); }
  return rem.slice(data.length);
}

const MASKS = [
  (r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (r, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0, (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

/** 15 format bits (level L, mask m), BCH-protected and masked. */
function formatBits(m) {
  const v = (0b01 << 3) | m;
  let r = v << 10;
  for (let i = 14; i >= 10; i--) if ((r >> i) & 1) r ^= 0x537 << (i - 10);
  return ((v << 10) | r) ^ 0x5412;
}

function penalty(g) {
  let p = 0, dark = 0;
  const line = (at) => {
    let run = 1, bits = '';
    for (let i = 0; i < SIZE; i++) {
      bits += at(i) ? 1 : 0;
      if (i && at(i) === at(i - 1)) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1;
    }
    for (const pat of ['10111010000', '00001011101']) for (let k = bits.indexOf(pat); k >= 0; k = bits.indexOf(pat, k + 1)) p += 40;
  };
  for (let i = 0; i < SIZE; i++) { line((c) => g[i][c]); line((r) => g[r][i]); }
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) {
    if (g[r][c]) dark++;
    if (r && c && g[r][c] === g[r - 1][c] && g[r][c] === g[r][c - 1] && g[r][c] === g[r - 1][c - 1]) p += 3;
  }
  return p + Math.floor(Math.abs((dark * 20) / (SIZE * SIZE) - 10)) * 10;
}

/** A 29x29 matrix of booleans (true = dark), or null when the text does not fit. */
export function qrMatrix(text) {
  const bytes = new TextEncoder().encode(text);
  if (!bytes.length || bytes.length > QR_MAX_BYTES) return null;
  let bits = '0100' + bytes.length.toString(2).padStart(8, '0') + [...bytes].map((b) => b.toString(2).padStart(8, '0')).join('');
  bits += '0'.repeat(Math.min(4, DATA * 8 - bits.length));
  bits += '0'.repeat((8 - (bits.length % 8)) % 8);
  const data = bits.match(/.{8}/g).map((b) => parseInt(b, 2));
  for (let i = 0; data.length < DATA; i++) data.push(i % 2 ? 0x11 : 0xec);
  const stream = [...data, ...errorCorrection(data)].map((b) => b.toString(2).padStart(8, '0')).join('') + '0'.repeat(7);

  const base = Array.from({ length: SIZE }, () => new Array(SIZE).fill(false));
  const fixed = Array.from({ length: SIZE }, () => new Array(SIZE).fill(false));
  const put = (r, c, v) => { if (r >= 0 && c >= 0 && r < SIZE && c < SIZE) { base[r][c] = v; fixed[r][c] = true; } };
  for (const [R, C] of [[0, 0], [0, SIZE - 7], [SIZE - 7, 0]]) for (let r = -1; r <= 7; r++) for (let c = -1; c <= 7; c++) {
    const d = Math.max(Math.abs(r - 3), Math.abs(c - 3));
    put(R + r, C + c, d !== 2 && d !== 4);
  }
  for (let i = 8; i < SIZE - 8; i++) { put(6, i, i % 2 === 0); put(i, 6, i % 2 === 0); }
  for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) put(22 + r, 22 + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
  for (let i = 0; i < 9; i++) { if (i !== 6) { fixed[8][i] = true; fixed[i][8] = true; } if (i < 8) { fixed[8][SIZE - 1 - i] = true; fixed[SIZE - 1 - i][8] = true; } }

  let best = null;
  MASKS.forEach((mask, m) => {
    const g = base.map((row) => [...row]);
    let k = 0, up = true;
    for (let right = SIZE - 1; right > 0; right -= 2) {
      if (right === 6) right--;
      for (let i = 0; i < SIZE; i++) for (const c of [right, right - 1]) {
        const r = up ? SIZE - 1 - i : i;
        if (!fixed[r][c]) g[r][c] = (stream[k++] === '1') !== mask(r, c);
      }
      up = !up;
    }
    const f = formatBits(m);
    const bit = (i) => ((f >> i) & 1) === 1;
    for (let i = 0; i < 15; i++) {
      if (i < 8) g[8][SIZE - 1 - i] = bit(i); else g[SIZE - 15 + i][8] = bit(i);
      if (i < 6) g[i][8] = bit(i); else if (i < 8) g[i + 1][8] = bit(i); else if (i === 8) g[8][7] = bit(i); else g[8][14 - i] = bit(i);
    }
    g[SIZE - 8][8] = true;
    const p = penalty(g);
    if (!best || p < best.p) best = { p, g };
  });
  return best.g;
}

/** Two modules per character, with the quiet zone; light on dark terminals is handled by drawing the light modules. */
export function qrText(text) {
  const g = qrMatrix(text);
  if (!g) return null;
  const Q = 2, at = (r, c) => !(g[r]?.[c] ?? false); // true = light
  const rows = [];
  for (let r = -Q; r < SIZE + Q; r += 2) {
    let line = '';
    for (let c = -Q; c < SIZE + Q; c++) { const a = at(r, c), b = r + 1 < SIZE + Q ? at(r + 1, c) : false; line += a && b ? '█' : a ? '▀' : b ? '▄' : ' '; }
    rows.push(line);
  }
  // Fixed colours, so it scans on light and dark terminals alike.
  return rows.map((l) => `\x1b[97;40m${l}\x1b[0m`).join('\n');
}
