// QR code for an address: byte mode, error correction M, versions 1-6 (up to 106 characters).
// `data` and `ecc` are bytes of one block; longer codes are cut into several equal blocks.
const versions = [{ data: 16, ecc: 10, blocks: 1, align: 0 }, { data: 28, ecc: 16, blocks: 1, align: 18 }, { data: 44, ecc: 26, blocks: 1, align: 22 }, { data: 32, ecc: 18, blocks: 2, align: 26 }, { data: 43, ecc: 24, blocks: 2, align: 30 }, { data: 27, ecc: 16, blocks: 4, align: 34 }];
const exp = new Uint8Array(512), log = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) { exp[i] = exp[i + 255] = x; log[x] = i; x = x << 1 ^ (x & 128 ? 0x11d : 0); }
const times = (a, b) => a && b ? exp[log[a] + log[b]] : 0;

function correction(data, size) {
  let generator = [1];
  for (let i = 0; i < size; i++) { const next = Array(generator.length + 1).fill(0); generator.forEach((c, j) => { next[j] ^= c; next[j + 1] ^= times(c, exp[i]); }); generator = next; }
  const rest = [...data, ...Array(size).fill(0)];
  for (let i = 0; i < data.length; i++) { const lead = rest[i]; if (lead) generator.forEach((c, j) => { rest[i + j] ^= times(c, lead); }); }
  return rest.slice(data.length);
}
const masks = [(r, c) => (r + c) % 2, r => r % 2, (r, c) => c % 3, (r, c) => (r + c) % 3, (r, c) => ((r >> 1) + Math.floor(c / 3)) % 2, (r, c) => r * c % 2 + r * c % 3, (r, c) => (r * c % 2 + r * c % 3) % 2, (r, c) => ((r + c) % 2 + r * c % 3) % 2];

function penalty(m) {
  const n = m.length; let score = 0, dark = 0;
  for (const get of [(a, b) => m[a][b], (a, b) => m[b][a]]) for (let a = 0; a < n; a++) {
    let run = 1; const line = Array.from({ length: n }, (_, b) => get(a, b)).join('');
    for (let b = 1; b <= n; b++) { if (b < n && line[b] === line[b - 1]) run++; else { if (run >= 5) score += run - 2; run = 1; } }
    for (let b = 0; b + 11 <= n; b++) if (['10111010000', '00001011101'].includes(line.slice(b, b + 11))) score += 40;
  }
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { dark += m[r][c]; if (r + 1 < n && c + 1 < n && m[r][c] === m[r][c + 1] && m[r][c] === m[r + 1][c] && m[r][c] === m[r + 1][c + 1]) score += 3; }
  return score + Math.floor(Math.abs(dark / n / n * 20 - 10)) * 10;
}

/** Rows of 0 and 1, without the quiet zone around them. */
export function qr(text) {
  const bytes = [...new TextEncoder().encode(text)], version = versions.findIndex(v => bytes.length + 2 <= v.data * v.blocks) + 1;
  if (!version) throw new RangeError('Address is too long for this code');
  const { data: size, ecc, blocks, align } = versions[version - 1], capacity = size * blocks, n = 17 + 4 * version;
  let bits = '0100' + bytes.length.toString(2).padStart(8, '0') + bytes.map(b => b.toString(2).padStart(8, '0')).join('');
  bits += '0'.repeat(Math.min(4, capacity * 8 - bits.length)); bits = bits.padEnd(Math.ceil(bits.length / 8) * 8, '0');
  const data = bits.match(/.{8}/g).map(b => parseInt(b, 2));
  for (let pad = 0; data.length < capacity; pad++) data.push(pad % 2 ? 0x11 : 0xec);
  const parts = Array.from({ length: blocks }, (_, i) => data.slice(i * size, (i + 1) * size)), checks = parts.map(part => correction(part, ecc));
  // Blocks are written byte by byte in turn, so a scratch hurts each of them a little.
  const inTurn = rows => rows[0].flatMap((_, i) => rows.map(row => row[i]));
  const stream = [...inTurn(parts), ...inTurn(checks)].map(b => b.toString(2).padStart(8, '0')).join('');

  const base = Array.from({ length: n }, () => Array(n).fill(null)), put = (r, c, v) => { if (r >= 0 && c >= 0 && r < n && c < n) base[r][c] = v; };
  for (const [r0, c0] of [[0, 0], [0, n - 7], [n - 7, 0]]) for (let r = -1; r < 8; r++) for (let c = -1; c < 8; c++) {
    const ring = Math.max(Math.abs(r - 3), Math.abs(c - 3)); put(r0 + r, c0 + c, ring === 2 || ring === 4 ? 0 : 1);
  }
  for (let i = 8; i < n - 8; i++) base[6][i] = base[i][6] = 1 - i % 2;
  if (align) for (let r = -2; r < 3; r++) for (let c = -2; c < 3; c++) base[align + r][align + c] = Math.max(Math.abs(r), Math.abs(c)) === 1 ? 0 : 1;
  const format = mask => {
    let rest = mask << 10; for (let i = 14; i >= 10; i--) if (rest >> i & 1) rest ^= 0x537 << i - 10;
    const code = (mask << 10 | rest) ^ 0x5412, places = [];
    for (let i = 0; i < 15; i++) {
      const v = code >> i & 1;
      places.push(i < 6 ? [i, 8, v] : i < 8 ? [i + 1, 8, v] : [n - 15 + i, 8, v], i < 8 ? [8, n - 1 - i, v] : i === 8 ? [8, 7, v] : [8, 14 - i, v]);
    }
    return [...places, [n - 8, 8, 1]];
  };
  for (const [r, c] of format(0)) base[r][c] = 0;
  const free = [];
  for (let right = n - 1, up = true; right > 0; right -= 2, up = !up) { if (right === 6) right--; for (let i = 0; i < n; i++) for (const c of [right, right - 1]) { const r = up ? n - 1 - i : i; if (base[r][c] === null) free.push([r, c]); } }
  return masks.map((mask, index) => {
    const m = base.map(row => row.slice());
    free.forEach(([r, c], i) => { m[r][c] = Number(stream[i] ?? 0) ^ (mask(r, c) === 0 ? 1 : 0); });
    for (const [r, c, v] of format(index)) m[r][c] = v;
    return m;
  }).reduce((best, m) => penalty(m) < penalty(best) ? m : best);
}
