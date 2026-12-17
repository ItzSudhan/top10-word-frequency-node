// Top-10 word frequency: read /input/<id>.in, write /output/<id>.out.
//
// main.ts only loads this file: Node.js strips the types of a .ts file before
// it runs it, and that costs time in proportion to the file, so the program
// itself lives in plain JavaScript.
//
// The bytes are counted in a hash table of typed arrays, with no strings until
// the ten answer words. On-stack replacement is compiled on the main thread:
// the scan is then fast at once instead of waiting for a background compile.
require('v8').setFlagsFromString('--no-concurrent-osr');
const fs = require('fs');

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// Table: 4 ints per slot: key, start + 1 (0 = empty), length, count.
// A word of up to 6 letters has an exact key (5 bits a letter, each 1 to 26),
// so equal keys and lengths are equal words; a longer word's key is a hash and
// equal keys are checked against its first occurrence, 4 bytes at a time.
let tab = null;
let mask = 0; // slots - 1
let used = 0;
let limit = 0;
let list = null; // base index of every occupied slot, in insertion order

function alloc(slots) {
  tab = new Int32Array(slots * 4);
  mask = slots - 1;
  limit = slots >> 1;
  const nl = new Int32Array(limit + 1);
  if (list !== null) nl.set(list.subarray(0, used));
  list = nl;
}

function grow() {
  const old = tab;
  alloc((mask + 1) * 2);
  for (let j = 0; j < used; j++) {
    const o = list[j];
    const key = old[o];
    let p = (Math.imul(key, -1640531535) >>> 7) & mask;
    while (tab[p * 4 + 1] !== 0) p = (p + 1) & mask;
    const b = p * 4;
    tab[b] = key;
    tab[b + 1] = old[o + 1];
    tab[b + 2] = old[o + 2];
    tab[b + 3] = old[o + 3];
    list[j] = b;
  }
}

// Counts the words from i on; returns where it stopped: n or more at the end,
// or earlier when the table is half full and must grow first (growing here
// would put a call into the optimised loop). dv views the same bytes as buf,
// and the text is followed by 8 spaces, so a 4-byte read never runs past it.
function count(buf, dv, i, n) {
  while (i < n) {
    let c = buf[i];
    if (c < 97) {
      i++;
      continue;
    }
    const s = i;
    let k = c & 31;
    c = buf[++i];
    while (c >= 97 && i - s < 6) {
      k = (k << 5) | (c & 31);
      c = buf[++i];
    }
    if (c >= 97) {
      // Past 6 letters, hash 4 bytes a step while all four are letters: a
      // letter has bit 0x40 set, and a space, tab, LF or CR does not.
      let x = dv.getInt32(i, true);
      while ((x & 0x40404040) === 0x40404040) {
        k = Math.imul(k ^ x, 16777619);
        i += 4;
        x = dv.getInt32(i, true);
      }
      c = buf[i];
      while (c >= 97) {
        k = Math.imul(k ^ c, 16777619);
        c = buf[++i];
      }
    }
    const len = i - s;
    let p = (Math.imul(k, -1640531535) >>> 7) & mask;
    for (;;) {
      const b = p * 4;
      const t = tab[b + 1];
      if (t === 0) {
        tab[b] = k;
        tab[b + 1] = s + 1;
        tab[b + 2] = len;
        tab[b + 3] = 1;
        list[used] = b;
        if (++used > limit) return i + 1;
        break;
      }
      if (tab[b] === k && tab[b + 2] === len) {
        if (len <= 6) {
          tab[b + 3]++;
          break;
        }
        const a = t - 1;
        let q = 0;
        const l4 = len - 4;
        while (q <= l4 && dv.getInt32(a + q, true) === dv.getInt32(s + q, true)) q += 4;
        while (q < len && buf[a + q] === buf[s + q]) q++;
        if (q === len) {
          tab[b + 3]++;
          break;
        }
      }
      p = (p + 1) & mask;
    }
    i++;
  }
  return i;
}

function countAll(buf, n) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.length);
  let i = 0;
  while ((i = count(buf, dv, i, n)) < n) grow();
}

// Byte order of two words: a word's end byte is below every letter, so a word
// that begins another comes first.
function before(buf, a, b) {
  for (;;) {
    const x = buf[a++];
    const y = buf[b++];
    if (x !== y) return x < y;
  }
}

const top = new Int32Array(10);
const sel = new Int32Array(10);
let cand = new Int32Array(16);
let nc = 0;

// One pass for the 10th highest count (with repeats) t9: only words at or
// above it can place. Every word at or above the running value of t9 is kept
// in cand, which then holds all those at or above the final one.
function tenth() {
  if (cand.length < used) cand = new Int32Array(used);
  top.fill(0);
  let t9 = 0;
  let k = 0;
  for (let j = 0; j < used; j++) {
    const b = list[j];
    const c = tab[b + 3];
    if (c >= t9) {
      cand[k++] = b;
      if (c > t9) {
        let q = 9;
        while (q > 0 && top[q - 1] < c) {
          top[q] = top[q - 1];
          q--;
        }
        top[q] = c;
        t9 = top[9];
      }
    }
  }
  nc = k;
  return t9;
}

// The best ten by count, then byte order, kept sorted by insertion in sel.
function pick(buf, t9) {
  let m = 0;
  for (let j = 0; j < nc; j++) {
    const b = cand[j];
    const c = tab[b + 3];
    if (c < t9) continue;
    const s = tab[b + 1] - 1;
    let q = m;
    if (q === 10) {
      const l = sel[9];
      const lc = tab[l + 3];
      if (c < lc || (c === lc && !before(buf, s, tab[l + 1] - 1))) continue;
      q = 9;
    } else {
      m++;
    }
    while (q > 0) {
      const o = sel[q - 1];
      const oc = tab[o + 3];
      if (oc > c || (oc === c && before(buf, tab[o + 1] - 1, s))) break;
      sel[q] = o;
      q--;
    }
    sel[q] = b;
  }
  return m;
}

function best(buf) {
  const m = pick(buf, tenth());
  let out = '';
  for (let q = 0; q < m; q++) {
    const b = sel[q];
    const s = tab[b + 1] - 1;
    out += buf.latin1Slice(s, s + tab[b + 2]) + ' ' + tab[b + 3] + '\n';
  }
  return out;
}

// Warm-up: every path runs once on a small text first, so the optimised code
// is built with type feedback for all of it and is not thrown away later.
{
  const w = Buffer.from('a bb a ccc bb dddddddd eeeeeeeeeeeeeeeee dddddddd eeeeeeeeeeeeeeeee ab ac ad ae af ag ah ai aj ak al a bb ccc ab ac dddddddx\t\n        ', 'latin1');
  alloc(4);
  countAll(w, w.length - 8);
  best(w);
}

for (const name of fs.readdirSync(inDir)) {
  if (!name.endsWith('.in')) continue;
  const fd = fs.openSync(inDir + '/' + name, 'r');
  const size = fs.fstatSync(fd).size;
  const buf = Buffer.allocUnsafe(size + 8);
  let n = 0;
  while (n < size) {
    const r = fs.readSync(fd, buf, n, size - n, null);
    if (r <= 0) break;
    n += r;
  }
  fs.closeSync(fd);
  buf.fill(32, n, n + 8); // end mark: every word ends before it
  // About one slot per 8 bytes, so that even a text of mostly distinct words
  // grows the table once at most (each growth compiles the scan again).
  let slots = 1 << 12;
  const want = n >> 3;
  while (slots < want && slots < 1 << 17) slots <<= 1;
  list = null;
  used = 0;
  alloc(slots);
  countAll(buf, n);
  fs.writeFileSync(outDir + '/' + name.slice(0, -3) + '.out', best(buf));
}
process.exit(0);
