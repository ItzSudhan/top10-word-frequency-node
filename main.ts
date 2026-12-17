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
  // Keep the best ten as we go: higher count first, then the word in byte
  // order (JS string comparison is by code unit, which is byte order for
  // a-z, and a word that begins another sorts first). `floor` is the count
  // a word needs to be considered once ten are held.
  const topW = [];
  const topC = [];
  let floor = 0;
  counts.forEach((c, w) => {
    if (c < floor) return;
    let p = topW.length;
    if (p === 10) {
      if (c === floor && w > topW[9]) return;
      topW.pop();
      topC.pop();
      p = 9;
    }
    while (p > 0 && (topC[p - 1] < c || (topC[p - 1] === c && topW[p - 1] > w))) p--;
    topW.splice(p, 0, w);
    topC.splice(p, 0, c);
    if (topW.length === 10) floor = topC[9];
  });
  let out = '';
  for (let k = 0; k < topW.length; k++) out += topW[k] + ' ' + topC[k] + '\n';
  return out;
}

for (const name of fs.readdirSync(inDir)) {
  if (!name.endsWith('.in')) continue;
  const buf = fs.readFileSync(inDir + '/' + name);
  fs.writeFileSync(outDir + '/' + name.slice(0, -3) + '.out', topTen(buf));
}
