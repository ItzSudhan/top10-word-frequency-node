// Assembles the word-counting WebAssembly module that main.ts embeds, and
// prints it as base64:  node wasm/build.mjs
//
// The module imports its memory (m.mem) and exports run(n, T, cap, R):
//  - bytes [0, n) of memory hold the text and byte n is a space; the 7 bytes
//    after it are zero while counting, so 8-byte loads near the end only see
//    non-letters past the text;
//  - T is the 16-aligned base of a zeroed hash table of `cap` (a power of two)
//    entries of 16 bytes: an 8-byte key, start + 1 (0 = empty) and the count;
//  - a word of up to 7 letters is its own key (its bytes, zero above them), so
//    equal keys are equal words; a longer word's key is a 32-bit hash of its
//    bytes and its length (low byte 0, so never a short word's key), and equal
//    keys are then checked byte by byte against the word's first occurrence;
//  - the table doubles (into fresh memory past the old one) at half load;
//  - R is a 16-aligned area of 10 x 16 bytes where run copies the entries of
//    the best ten, highest count first, ties in byte order; it returns how
//    many it wrote.
// Letters are bytes 97 to 122; every other byte of the text is below 97, so
// (x + 0x1F..1F) & 0x80..80 marks the letter bytes of an 8-byte load x.

function uleb(n) {
  const out = [];
  for (;;) {
    const b = n & 0x7f;
    n >>>= 7;
    if (n) out.push(b | 0x80);
    else {
      out.push(b);
      return out;
    }
  }
}

function sleb(v) {
  let n = BigInt.asIntN(64, BigInt(v));
  const out = [];
  for (;;) {
    const b = Number(n & 0x7fn);
    n >>= 7n;
    if ((n === 0n && !(b & 0x40)) || (n === -1n && b & 0x40)) {
      out.push(b);
      return out;
    }
    out.push(b | 0x80);
  }
}

const I32 = 0x7f;
const I64 = 0x7e;

class F {
  constructor(params, locals) {
    this.names = new Map();
    params.forEach((nm, i) => this.names.set(nm, i));
    this.locals = locals;
    locals.forEach(([nm], j) => this.names.set(nm, params.length + j));
    this.code = [];
  }
  op(...bs) { this.code.push(...bs); return this; }
  raw(bs) { this.code.push(...bs); return this; }
  g(nm) { return this.op(0x20, ...uleb(this.names.get(nm))); }
  s(nm) { return this.op(0x21, ...uleb(this.names.get(nm))); }
  t(nm) { return this.op(0x22, ...uleb(this.names.get(nm))); }
  c(v) { return this.op(0x41, ...sleb(v)); }
  c64(v) { return this.op(0x42, ...sleb(v)); }
  ld(off = 0) { return this.op(0x28, 0x02, ...uleb(off)); }
  ld64(off = 0) { return this.op(0x29, 0x00, ...uleb(off)); }
  ld8(off = 0) { return this.op(0x2d, 0x00, ...uleb(off)); }
  st(off = 0) { return this.op(0x36, 0x02, ...uleb(off)); }
  st64(off = 0) { return this.op(0x37, 0x00, ...uleb(off)); }
  block() { return this.op(0x02, 0x40); }
  loop() { return this.op(0x03, 0x40); }
  if_() { return this.op(0x04, 0x40); }
  ifI32() { return this.op(0x04, I32); }
  else_() { return this.op(0x05); }
  end() { return this.op(0x0b); }
  br(d) { return this.op(0x0c, d); }
  brIf(d) { return this.op(0x0d, d); }
  ret() { return this.op(0x0f); }
  call(idx) { return this.op(0x10, ...uleb(idx)); }
  body() {
    const groups = [];
    for (const [, ty] of this.locals) groups.push(...uleb(1), ty);
    const b = [...uleb(this.locals.length), ...groups, ...this.code, 0x0b];
    return [...uleb(b.length), ...b];
  }
}

// i32
const ADD = 0x6a, SUB = 0x6b, AND = 0x71, SHL = 0x74, SHRU = 0x76;
const EQZ = 0x45, EQ = 0x46, NE = 0x47, LTU = 0x49, GTU = 0x4b, GEU = 0x4f;
// i64
const X_EQZ = 0x50, X_EQ = 0x51, X_NE = 0x52;
const X_CTZ = 0x7a, X_ADD = 0x7c, X_SUB = 0x7d, X_MUL = 0x7e, X_AND = 0x83, X_OR = 0x84, X_XOR = 0x85, X_SHL = 0x86, X_SHRU = 0x88;
const WRAP = 0xa7, EXTU = 0xad;
const MEMSIZE = [0x3f, 0x00];
const MEMGROW = [0x40, 0x00];

const C1F = 0x1f1f1f1f1f1f1f1fn;
const C80 = 0x8080808080808080n;
const GOLD = 0x9e3779b97f4a7c15n;

// before(e1, e2) -> i32: does table entry e1 rank before entry e2?
// Higher count first; equal counts in byte order, compared up to the first
// differing byte (a word's end byte is below every letter, so a word that
// begins another comes first).
const bf = new F(['e1', 'e2'], [['c1', I32], ['c2', I32], ['a', I32], ['b', I32], ['x', I32], ['y', I32]]);
bf.g('e1').ld(12).t('c1').g('e2').ld(12).t('c2')
  .op(NE).if_().g('c1').g('c2').op(GTU).ret().end()
  .g('e1').ld(8).c(1).op(SUB).s('a').g('e2').ld(8).c(1).op(SUB).s('b')
  .loop()
    .g('a').ld8().t('x').g('b').ld8().t('y')
    .op(NE).if_().g('x').g('y').op(LTU).ret().end()
    .g('a').c(1).op(ADD).s('a').g('b').c(1).op(ADD).s('b')
    .br(0)
  .end()
  .c(0);

const r = new F(['n', 'T', 'cap', 'R'], [
  ['i', I32], ['s', I32], ['mask', I32], ['addr', I32], ['t', I32], ['len', I32], ['used', I32],
  ['limit', I32], ['q', I32], ['NT', I32], ['ncap', I32], ['nmask', I32], ['e', I32], ['na', I32],
  ['need', I32], ['size', I32], ['pos', I32], ['floor', I32], ['end', I32], ['p', I32], ['k', I32],
  ['a', I32], ['b', I32],
  ['x', I64], ['m', I64], ['key', I64], ['h', I64], ['bit', I64]]);
const BF_IDX = 0;

// base + ((wrap((key * GOLD) >> 32) & mask) << 4)
const slotOf = (f, key, base, msk) =>
  f.g(base).g(key).c64(GOLD).op(X_MUL).c64(32).op(X_SHRU).op(WRAP).g(msk).op(AND).c(4).op(SHL).op(ADD);
// x on the stack -> the high bit of each of its letter bytes
const letters = (f) => f.c64(C1F).op(X_ADD).c64(C80).op(X_AND);

r.g('cap').c(1).op(SUB).s('mask')
  .g('cap').c(1).op(SHRU).s('limit')
  .block() // done
    .loop() // scan
      .g('i').g('n').op(GEU).brIf(1)
      .g('i').ld64();
letters(r)
      .t('m').op(X_EQZ)
      .if_().g('i').c(8).op(ADD).s('i').br(1).end()
      .g('i').g('m').op(X_CTZ).op(WRAP).c(3).op(SHRU).op(ADD).t('s').s('i')
      .g('s').ld64().t('x');
letters(r)
      .c64(C80).op(X_XOR).t('m').op(X_EQZ).op(EQZ)
      .if_()
        // short word: it ends inside these 8 bytes
        .g('m').op(X_CTZ).t('bit')
        .op(WRAP).c(3).op(SHRU).g('s').op(ADD).s('i')
        .g('x').c64(1).g('bit').c64(7).op(X_SUB).op(X_SHL).c64(1).op(X_SUB).op(X_AND).s('key')
      .else_()
        // long word: hash it 8 bytes at a time
        .g('x').s('h')
        .g('s').c(8).op(ADD).s('p')
        .block()
          .loop()
            .g('p').ld64().t('x');
letters(r)
            .c64(C80).op(X_XOR).t('m').op(X_EQZ)
            .if_()
              .g('h').c64(GOLD).op(X_MUL).g('x').op(X_XOR).s('h')
              .g('p').c(8).op(ADD).s('p')
              .br(1)
            .end()
            .g('m').op(X_CTZ).s('bit')
            .g('h').c64(GOLD).op(X_MUL)
            .g('x').c64(1).g('bit').c64(7).op(X_SUB).op(X_SHL).c64(1).op(X_SUB).op(X_AND)
            .op(X_XOR).s('h')
            .g('p').g('bit').op(WRAP).c(3).op(SHRU).op(ADD).s('p')
          .end()
        .end()
        .g('p').g('s').op(SUB).s('len')
        .g('p').s('i')
        .g('h').c64(GOLD).op(X_MUL).c64(32).op(X_SHRU).c64(32).op(X_SHL)
        .g('len').op(EXTU).c64(8).op(X_SHL).op(X_OR).s('key')
      .end();
slotOf(r, 'key', 'T', 'mask')
      .s('addr')
      .block() // found
        .loop() // probe
          .g('addr').ld(8).t('t').op(EQZ)
          .if_()
            .g('addr').g('key').st64(0)
            .g('addr').g('s').c(1).op(ADD).st(8)
            .g('addr').c(1).st(12)
            .g('used').c(1).op(ADD).t('used').g('limit').op(GTU)
            .if_()
              // grow: a table twice the size right after the old one
              .g('T').g('cap').c(4).op(SHL).op(ADD).s('NT')
              .g('cap').c(1).op(SHL).s('ncap')
              .g('ncap').c(1).op(SUB).s('nmask')
              .g('NT').g('ncap').c(4).op(SHL).op(ADD).s('need')
              .g('need').op(...MEMSIZE).c(16).op(SHL).op(GTU)
              .if_()
                .g('need').c(65535).op(ADD).c(16).op(SHRU).op(...MEMSIZE).op(SUB)
                .op(...MEMGROW).c(-1).op(EQ).if_().op(0x00).end()
              .end()
              .c(0).s('q')
              .block()
                .loop()
                  .g('q').g('cap').op(GEU).brIf(1)
                  .g('T').g('q').c(4).op(SHL).op(ADD).t('e').ld(8)
                  .if_()
                    .g('e').ld64(0).s('x');
slotOf(r, 'x', 'NT', 'nmask')
                    .s('na')
                    .block()
                      .loop()
                        .g('na').ld(8).op(EQZ).brIf(1)
                        .g('NT').g('na').g('NT').op(SUB).c(16).op(ADD).g('nmask').c(4).op(SHL).op(AND).op(ADD).s('na')
                        .br(0)
                      .end()
                    .end()
                    .g('na').g('x').st64(0)
                    .g('na').g('e').ld64(8).st64(8)
                  .end()
                  .g('q').c(1).op(ADD).s('q')
                  .br(0)
                .end()
              .end()
              .g('NT').s('T').g('ncap').s('cap').g('nmask').s('mask')
              .g('cap').c(1).op(SHRU).s('limit')
            .end()
            .br(2) // found
          .end()
          .g('addr').ld64(0).g('key').op(X_EQ)
          .if_()
            .g('key').op(WRAP).c(255).op(AND)
            .if_() // a short key: the same word
              .g('addr').g('addr').ld(12).c(1).op(ADD).st(12)
              .br(3) // found
            .end()
            // a long key: compare the len bytes with the first occurrence
            .g('t').c(1).op(SUB).s('a')
            .c(0).s('k')
            .block() // differ
              .loop()
                .g('k').c(8).op(ADD).g('len').op(GTU)
                .if_()
                  // the last len - k (0 to 8) bytes
                  .g('a').g('k').op(ADD).ld64().g('s').g('k').op(ADD).ld64().op(X_XOR)
                  .c64(1).g('len').g('k').op(SUB).c(3).op(SHL).op(EXTU).op(X_SHL).c64(1).op(X_SUB)
                  .op(X_AND).op(X_EQZ).op(EQZ).brIf(2) // differ
                  .g('addr').g('addr').ld(12).c(1).op(ADD).st(12)
                  .br(5) // found
                .end()
                .g('a').g('k').op(ADD).ld64().g('s').g('k').op(ADD).ld64().op(X_NE).brIf(1) // differ
                .g('k').c(8).op(ADD).s('k')
                .br(0)
              .end()
            .end()
          .end()
          .g('T').g('addr').g('T').op(SUB).c(16).op(ADD).g('mask').c(4).op(SHL).op(AND).op(ADD).s('addr')
          .br(0)
        .end()
      .end()
      .br(0)
    .end()
  .end()
  // the best ten into R, as copies of their 16-byte entries
  .c(0).s('size').c(1).s('floor')
  .g('T').g('cap').c(4).op(SHL).op(ADD).s('end')
  .g('T').s('e')
  .block()
    .loop()
      .g('e').g('end').op(GEU).brIf(1)
      .g('e').ld(12).g('floor').op(GEU)
      .if_()
        .g('size').c(10).op(EQ)
        .ifI32()
          .g('e').g('R').c(144).op(ADD).call(BF_IDX)
        .else_()
          .c(1)
        .end()
        .if_()
          .g('size').c(10).op(EQ).if_().c(9).s('size').end()
          .g('size').s('pos')
          .block()
            .loop()
              .g('pos').op(EQZ).brIf(1)
              .g('e').g('R').g('pos').c(1).op(SUB).c(4).op(SHL).op(ADD).call(BF_IDX).op(EQZ).brIf(1)
              .g('R').g('pos').c(4).op(SHL).op(ADD)
              .g('R').g('pos').c(1).op(SUB).c(4).op(SHL).op(ADD).ld64(0).st64(0)
              .g('R').g('pos').c(4).op(SHL).op(ADD)
              .g('R').g('pos').c(1).op(SUB).c(4).op(SHL).op(ADD).ld64(8).st64(8)
              .g('pos').c(1).op(SUB).s('pos')
              .br(0)
            .end()
          .end()
          .g('R').g('pos').c(4).op(SHL).op(ADD).g('e').ld64(0).st64(0)
          .g('R').g('pos').c(4).op(SHL).op(ADD).g('e').ld64(8).st64(8)
          .g('size').c(1).op(ADD).s('size')
          .g('size').c(10).op(EQ).if_().g('R').ld(156).s('floor').end()
        .end()
      .end()
      .g('e').c(16).op(ADD).s('e')
      .br(0)
    .end()
  .end()
  .g('size');

const section = (id, payload) => [id, ...uleb(payload.length), ...payload];
const vec = (items) => [...uleb(items.length), ...items.flat()];

const types = vec([
  [0x60, ...vec([[I32], [I32]]), ...vec([[I32]])], // before
  [0x60, ...vec([[I32], [I32], [I32], [I32]]), ...vec([[I32]])], // run
]);
const name = (s) => [...uleb(s.length), ...Buffer.from(s, 'latin1')];
const imports = vec([[...name('m'), ...name('mem'), 0x02, 0x00, ...uleb(1)]]);
const funcs = vec([uleb(0), uleb(1)]);
const exportsSec = vec([[...name('run'), 0x00, ...uleb(1)]]);
const code = vec([bf.body(), r.body()]);
const module = Buffer.from([
  0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
  ...section(1, types), ...section(2, imports), ...section(3, funcs), ...section(7, exportsSec), ...section(10, code),
]);
new WebAssembly.Module(module); // validates
console.log(module.toString('base64'));
