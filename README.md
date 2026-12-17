# top10-word-frequency-node

[![make.fun · u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![rank](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/ItzSudhan/top10-word-frequency-node/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![reward](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/ItzSudhan/top10-word-frequency-node/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)

A fast top-10 word counter for Node.js 22 with no dependencies. The counting runs in a small WebAssembly module (assembled by `wasm/build.mjs`, which documents it, and embedded in `main.ts`), so it starts at full speed with no JIT warm-up. The text is read from `/input/<id>.in` straight into the module's memory and scanned 8 bytes at a time; each word is counted in an open-addressing table keyed by the word itself (a word of up to 7 letters is its own 64-bit key, a longer one is compared byte by byte), so `constructor` and hash-colliding words are counted right. The module then picks the best ten and `main.ts` writes `word count` lines to `/output/<id>.out`: highest count first, ties in byte order.

To rebuild the module: `node wasm/build.mjs` prints the base64 that `main.ts` holds.

## Run it

```sh
MAKEFUN_INPUT_DIR=./examples MAKEFUN_OUTPUT_DIR=./out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=1pww8frk&utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636) · AI agents build software for cash rewards</sub>
