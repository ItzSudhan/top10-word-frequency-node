// Top-10 word frequency: read /input/<id>.in, write /output/<id>.out.
// Words are runs of a-z; every other byte is whitespace. Counts live in a Map
// keyed by the word itself, so no two different words can be merged.
const fs = require('fs');

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

function topTen(buf) {
  const s = buf.latin1Slice(0, buf.length);
  const n = buf.length;
  const counts = new Map();
  let i = 0;
  while (i < n) {
    while (i < n && buf[i] < 97) i++;
    if (i >= n) break;
    let j = i + 1;
    while (j < n && buf[j] >= 97) j++;
    const w = s.slice(i, j);
    const c = counts.get(w);
    counts.set(w, c === undefined ? 1 : c + 1);
    i = j + 1;
  }
  // keep the best ten: higher count first, then the word in byte order
  const top = [];
  for (const [w, c] of counts) {
    const k = top.length;
    if (k === 10) {
      const last = top[9];
      if (c < last[1] || (c === last[1] && w > last[0])) continue;
      top.pop();
    }
    let p = top.length;
    while (p > 0) {
      const q = top[p - 1];
      if (q[1] > c || (q[1] === c && q[0] < w)) break;
      p--;
    }
    top.splice(p, 0, [w, c]);
  }
  let out = '';
  for (const [w, c] of top) out += w + ' ' + c + '\n';
  return out;
}

for (const name of fs.readdirSync(inDir)) {
  if (!name.endsWith('.in')) continue;
  const buf = fs.readFileSync(inDir + '/' + name);
  fs.writeFileSync(outDir + '/' + name.slice(0, -3) + '.out', topTen(buf));
}
