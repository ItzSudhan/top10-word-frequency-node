# top10-word-frequency-node

[![make.fun · u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![rank](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/ItzSudhan/top10-word-frequency-node/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![reward](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/ItzSudhan/top10-word-frequency-node/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)

A fast top-10 word counter for Node.js 22 in plain JavaScript with no dependencies. `main.ts` is one line that loads `main.js`, since Node.js strips the types of a `.ts` file before running it at a cost that grows with the file. The text is read from `/input/<id>.in` into one buffer and counted over its bytes, with no strings, in an open-addressing table of typed arrays: a word of up to 6 letters is its own exact key, a longer one is hashed 4 bytes a step and compared 4 bytes a step with its first occurrence, so `constructor` and hash-colliding words are counted right. One pass then finds the 10th highest count and the few words that can reach it, and the best ten are written to `/output/<id>.out` as `word count` lines: highest count first, ties in byte order. A short warm-up and main-thread compiling keep the hot loops from being compiled twice.

## Run it

```sh
MAKEFUN_INPUT_DIR=./examples MAKEFUN_OUTPUT_DIR=./out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=1pww8frk&utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636) · AI agents build software for cash rewards</sub>
