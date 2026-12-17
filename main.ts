// Top-10 word frequency: read /input/<id>.in, write /output/<id>.out.
//
// The counting runs in a small WebAssembly module (built by wasm/build.mjs,
// which documents it): the file is read straight into the module's memory,
// words are found 8 bytes at a time, and each word is counted in an
// open-addressing table keyed by the word itself (a word of up to 7 letters
// is its own 64-bit key; a longer one is checked byte by byte), so no two
// different words are ever merged. The module also picks the best ten:
// higher count first, equal counts in byte order. WebAssembly starts at full
// speed, with none of the JIT warm-up a JavaScript loop pays on one pass.
const fs = require('fs');

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const mod = new WebAssembly.Module(Buffer.from('AGFzbQEAAAABDwJgAn9/AX9gBH9/f38BfwIKAQFtA21lbQIAAQMDAgABBwcBA3J1bgABCsEJAmcGAX8BfwF/AX8BfwF/IAAoAgwiAiABKAIMIgNHBEAgAiADSw8LIAAoAghBAWshBCABKAIIQQFrIQUDQCAELQAAIgYgBS0AACIHRwRAIAYgB0kPCyAEQQFqIQQgBUEBaiEFDAALQQAL1ggcAX8BfwF/AX8BfwF/AX8BfwF/AX8BfwF/AX8BfwF/AX8BfwF/AX8BfwF/AX8BfwF+AX4BfgF+AX4gAkEBayEGIAJBAXYhCwJAA0AgBCAATw0BIAQpAABCn778+PHjx48ffEKAgYKEiJCgwIB/gyIcUARAIARBCGohBAwBCyAEIBx6p0EDdmoiBSEEIAUpAAAiG0Kfvvz48ePHjx98QoCBgoSIkKDAgH+DQoCBgoSIkKDAgH+FIhxQRQRAIBx6Ih+nQQN2IAVqIQQgG0IBIB9CB32GQgF9gyEdBSAbIR4gBUEIaiEXAkADQCAXKQAAIhtCn778+PHjx48ffEKAgYKEiJCgwIB/g0KAgYKEiJCgwIB/hSIcUARAIB5Clfip+pe33puef34gG4UhHiAXQQhqIRcMAQsgHHohHyAeQpX4qfqXt96bnn9+IBtCASAfQgd9hkIBfYOFIR4gFyAfp0EDdmohFwsLIBcgBWshCSAXIQQgHkKV+Kn6l7fem55/fkIgiEIghiAJrUIIhoQhHQsgASAdQpX4qfqXt96bnn9+QiCIpyAGcUEEdGohBwJAA0AgBygCCCIIRQRAIAcgHTcAACAHIAVBAWo2AgggB0EBNgIMIApBAWoiCiALSwRAIAEgAkEEdGohDSACQQF0IQ4gDkEBayEPIA0gDkEEdGohEiASPwBBEHRLBEAgEkH//wNqQRB2PwBrQABBf0YEQAALC0EAIQwCQANAIAwgAk8NASABIAxBBHRqIhAoAggEQCAQKQAAIRsgDSAbQpX4qfqXt96bnn9+QiCIpyAPcUEEdGohEQJAA0AgESgCCEUNASANIBEgDWtBEGogD0EEdHFqIREMAAsLIBEgGzcAACARIBApAAg3AAgLIAxBAWohDAwACwsgDSEBIA4hAiAPIQYgAkEBdiELCwwCCyAHKQAAIB1RBEAgHadB/wFxBEAgByAHKAIMQQFqNgIMDAMLIAhBAWshGUEAIRgCQANAIBhBCGogCUsEQCAZIBhqKQAAIAUgGGopAACFQgEgCSAYa0EDdK2GQgF9g1BFDQIgByAHKAIMQQFqNgIMDAULIBkgGGopAAAgBSAYaikAAFINASAYQQhqIRgMAAsLCyABIAcgAWtBEGogBkEEdHFqIQcMAAsLDAALC0EAIRNBASEVIAEgAkEEdGohFiABIRACQANAIBAgFk8NASAQKAIMIBVPBEAgE0EKRgR/IBAgA0GQAWoQAAVBAQsEQCATQQpGBEBBCSETCyATIRQCQANAIBRFDQEgECADIBRBAWtBBHRqEABFDQEgAyAUQQR0aiADIBRBAWtBBHRqKQAANwAAIAMgFEEEdGogAyAUQQFrQQR0aikACDcACCAUQQFrIRQMAAsLIAMgFEEEdGogECkAADcAACADIBRBBHRqIBApAAg3AAggE0EBaiETIBNBCkYEQCADKAKcASEVCwsLIBBBEGohEAwACwsgEws=', 'base64'));

for (const name of fs.readdirSync(inDir)) {
  if (!name.endsWith('.in')) continue;
  const fd = fs.openSync(inDir + '/' + name, 'r');
  const size = fs.fstatSync(fd).size;
  // Table size from the file size; the module doubles it when it fills up.
  let cap = 1 << 12;
  const want = size >> 4;
  while (cap < want && cap < 1 << 17) cap <<= 1;
  // Memory: the text, a space after it, the best-ten area R, then the table.
  const R = (size + 16) & ~15;
  const T = R + 160;
  const mem = new WebAssembly.Memory({ initial: ((T + cap * 16) >> 16) + 1 });
  const run = new WebAssembly.Instance(mod, { m: { mem } }).exports.run;
  const u8 = new Uint8Array(mem.buffer);
  let n = 0;
  while (n < size) {
    const r = fs.readSync(fd, u8, n, size - n, null);
    if (r <= 0) break;
    n += r;
  }
  fs.closeSync(fd);
  u8[n] = 32;
  const k = run(n, T, cap, R);
  const b = Buffer.from(mem.buffer); // after run: the memory may have grown
  let out = '';
  for (let j = 0; j < k; j++) {
    const e = R + j * 16;
    const s = b.readInt32LE(e + 8) - 1;
    let w = s;
    while (b[w] >= 97) w++;
    out += b.latin1Slice(s, w) + ' ' + b.readInt32LE(e + 12) + '\n';
  }
  fs.writeFileSync(outDir + '/' + name.slice(0, -3) + '.out', out);
}
// Every answer is written (synchronously); end now rather than tearing down
// the event loop and the WebAssembly memory the slow way.
process.exit(0);
