/**
 * QR code of a pairing link: byte mode, level M, versions 1 to 10 (213 bytes).
 * Drawn here because the link holds a secret: no service may be asked for it.
 */
type Version = { ecc: number; blocks: number; total: number; align: readonly number[] };

const VERSIONS: readonly Version[] = [
  { ecc: 10, blocks: 1, total: 26, align: [] },
  { ecc: 16, blocks: 1, total: 44, align: [18] },
  { ecc: 26, blocks: 1, total: 70, align: [22] },
  { ecc: 18, blocks: 2, total: 100, align: [26] },
  { ecc: 24, blocks: 2, total: 134, align: [30] },
  { ecc: 16, blocks: 4, total: 172, align: [34] },
  { ecc: 18, blocks: 4, total: 196, align: [22, 38] },
  { ecc: 22, blocks: 4, total: 242, align: [24, 42] },
  { ecc: 22, blocks: 5, total: 292, align: [26, 46] },
  { ecc: 26, blocks: 5, total: 346, align: [28, 50] },
];

const MASKS: readonly ((x: number, y: number) => number)[] = [
  (x, y) => (x + y) % 2, (_x, y) => y % 2, (x) => x % 3, (x, y) => (x + y) % 3,
  (x, y) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2, (x, y) => ((x * y) % 2) + ((x * y) % 3),
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2,
];

/** Multiplication in GF(256), polynomial 0x11d. */
function times(a: number, b: number): number {
  let out = 0;
  for (let left = a, right = b; right; right >>= 1) {
    if (right & 1) out ^= left;
    left = (left << 1) ^ (left & 128 ? 0x11d : 0);
  }
  return out;
}

function reedSolomon(data: readonly number[], size: number): number[] {
  let generator = [1];
  for (let i = 0, root = 1; i < size; i += 1, root = times(root, 2)) {
    const shifted = [...generator, 0];
    generator = shifted.map((value, k) => value ^ (k > 0 ? times(generator[k - 1] ?? 0, root) : 0));
  }
  const rest = [...data, ...new Array<number>(size).fill(0)];
  for (let i = 0; i < data.length; i += 1) {
    const factor = rest[i] ?? 0;
    if (factor) generator.forEach((value, k) => { rest[i + k] = (rest[i + k] ?? 0) ^ times(value, factor); });
  }
  return rest.slice(data.length);
}

/** The words of the code, data then corrections, interleaved block by block. */
function wordsOf(bytes: Uint8Array, version: Version, long: boolean): number[] {
  const { ecc, blocks, total } = version;
  const room = total - ecc * blocks;
  const bits: number[] = [];
  const put = (value: number, count: number): void => { for (let i = count - 1; i >= 0; i -= 1) bits.push((value >> i) & 1); };
  put(4, 4);
  put(bytes.length, long ? 16 : 8);
  bytes.forEach((byte) => put(byte, 8));
  put(0, Math.min(4, room * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let pad = 0xec; data.length < room; pad ^= 0xec ^ 0x11) data.push(pad);

  const short = Math.floor(room / blocks);
  const parts: number[][] = [];
  for (let i = 0, at = 0; i < blocks; i += 1) {
    const size = short + (i >= blocks - (room % blocks) ? 1 : 0);
    parts.push(data.slice(at, at + size));
    at += size;
  }
  const checks = parts.map((part) => reedSolomon(part, ecc));
  const words: number[] = [];
  const weave = (rows: readonly number[][], length: number): void => {
    for (let i = 0; i < length; i += 1) for (const row of rows) { const word = row[i]; if (word !== undefined) words.push(word); }
  };
  weave(parts, short + 1);
  weave(checks, ecc);
  return words;
}

/** Square grid of modules; those of the frame (`fixed`) take no data and no mask. */
class Grid {
  private readonly dark: Uint8Array;
  private readonly fixed: Uint8Array;

  constructor(readonly size: number) {
    this.dark = new Uint8Array(size * size);
    this.fixed = new Uint8Array(size * size);
  }

  get(x: number, y: number): number { return this.dark[y * this.size + x] ?? 0; }
  isFixed(x: number, y: number): boolean { return this.fixed[y * this.size + x] === 1; }
  write(x: number, y: number, on: number): void { this.dark[y * this.size + x] = on; }

  fix(x: number, y: number, on: boolean): void {
    if (x < 0 || y < 0 || x >= this.size || y >= this.size) return;
    this.write(x, y, on ? 1 : 0);
    this.fixed[y * this.size + x] = 1;
  }

  square(cx: number, cy: number, radius: number, dark: (distance: number) => boolean): void {
    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) this.fix(cx + dx, cy + dy, dark(Math.max(Math.abs(dx), Math.abs(dy))));
    }
  }

  flip(mask: number): void {
    const hides = MASKS[mask];
    if (!hides) return;
    for (let y = 0; y < this.size; y += 1) {
      for (let x = 0; x < this.size; x += 1) if (!this.isFixed(x, y) && hides(x, y) === 0) this.write(x, y, this.get(x, y) ^ 1);
    }
  }
}

function checked(value: number, polynomial: number, degree: number): number {
  let rest = value;
  for (let i = 0; i < degree; i += 1) rest = (rest << 1) ^ ((rest >> (degree - 1)) * polynomial);
  return (value << degree) | rest;
}

function drawFormat(grid: Grid, mask: number): void { // Level M = 00.
  const { size } = grid;
  const format = checked(mask, 0x537, 10) ^ 0x5412;
  const bit = (i: number): boolean => ((format >> i) & 1) === 1;
  for (let i = 0; i < 6; i += 1) { grid.fix(8, i, bit(i)); grid.fix(5 - i, 8, bit(i + 9)); }
  grid.fix(8, 7, bit(6));
  grid.fix(8, 8, bit(7));
  grid.fix(7, 8, bit(8));
  for (let i = 0; i < 8; i += 1) grid.fix(size - 1 - i, 8, bit(i));
  for (let i = 8; i < 15; i += 1) grid.fix(8, size - 15 + i, bit(i));
  grid.fix(8, size - 8, true);
}

function drawFrame(grid: Grid, number: number, align: readonly number[]): void {
  const { size } = grid;
  for (let i = 0; i < size; i += 1) { grid.fix(6, i, i % 2 === 0); grid.fix(i, 6, i % 2 === 0); }
  const marks = align.length ? [6, ...align] : [];
  const last = marks.at(-1);
  for (const x of marks) {
    for (const y of marks) {
      const corner = (x === 6 && y === 6) || (x === 6 && y === last) || (x === last && y === 6);
      if (!corner) grid.square(x, y, 2, (distance) => distance !== 1);
    }
  }
  const eye = (distance: number): boolean => distance !== 2 && distance !== 4;
  grid.square(3, 3, 4, eye);
  grid.square(size - 4, 3, 4, eye);
  grid.square(3, size - 4, 4, eye);
  if (number >= 7) {
    const version = checked(number, 0x1f25, 12);
    for (let i = 0; i < 18; i += 1) {
      const far = size - 11 + (i % 3);
      const near = Math.floor(i / 3);
      const on = ((version >> i) & 1) === 1;
      grid.fix(far, near, on);
      grid.fix(near, far, on);
    }
  }
  drawFormat(grid, 0);
}

function drawWords(grid: Grid, words: readonly number[]): void {
  const { size } = grid;
  let at = 0;
  for (let right = size - 1; right > 0; right -= 2) {
    if (right === 6) right = 5;
    for (let i = 0; i < size; i += 1) {
      const y = ((right + 1) & 2) === 0 ? size - 1 - i : i;
      for (const x of [right, right - 1]) {
        if (grid.isFixed(x, y)) continue;
        grid.write(x, y, ((words[at >> 3] ?? 0) >> (7 - (at & 7))) & 1);
        at += 1;
      }
    }
  }
}

/** Long runs, big blocks and lookalikes of the eyes make a code harder to read: the lowest score is the best. */
function score(grid: Grid): number {
  const { size } = grid;
  const EYE = [1, 0, 1, 1, 1, 0, 1];
  let penalty = 0;
  let dark = 0;
  for (let line = 0; line < size; line += 1) {
    for (const at of [(i: number) => grid.get(i, line), (i: number) => grid.get(line, i)]) {
      for (let i = 1, run = 1; i <= size; i += 1) {
        if (i < size && at(i) === at(i - 1)) run += 1;
        else { if (run >= 5) penalty += run - 2; run = 1; }
      }
      for (let i = 0; i + 7 <= size; i += 1) if (EYE.every((value, k) => at(i + k) === value)) penalty += 40;
    }
  }
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const on = grid.get(x, y);
      dark += on;
      if (x && y && on === grid.get(x, y - 1) && on === grid.get(x - 1, y) && on === grid.get(x - 1, y - 1)) penalty += 3;
    }
  }
  return penalty + Math.floor(Math.abs(dark / size / size - 0.5) * 20) * 10;
}

/** The SVG path of the dark modules, and the side of the drawing with its quiet zone. */
export type QrDrawing = { side: number; path: string };

export function qrCode(text: string): Grid {
  const bytes = new TextEncoder().encode(text);
  const index = VERSIONS.findIndex((row, i) => bytes.length + (i >= 9 ? 3 : 2) <= row.total - row.ecc * row.blocks);
  const version = VERSIONS[index];
  if (!version) throw new Error('qr_too_long');
  const number = index + 1;
  const grid = new Grid(17 + number * 4);
  drawFrame(grid, number, version.align);
  drawWords(grid, wordsOf(bytes, version, number >= 10));
  let best = 0;
  let lowest = Infinity;
  MASKS.forEach((_, mask) => {
    drawFormat(grid, mask);
    grid.flip(mask);
    const penalty = score(grid);
    grid.flip(mask);
    if (penalty < lowest) { lowest = penalty; best = mask; }
  });
  drawFormat(grid, best);
  grid.flip(best);
  return grid;
}

const QUIET_ZONE = 4;

export function drawQr(text: string): QrDrawing {
  const grid = qrCode(text);
  let path = '';
  for (let y = 0; y < grid.size; y += 1) {
    for (let x = 0; x < grid.size; x += 1) if (grid.get(x, y)) path += `M${x + QUIET_ZONE} ${y + QUIET_ZONE}h1v1h-1z`;
  }
  return { side: grid.size + 2 * QUIET_ZONE, path };
}
