# token-radar-01

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar: it reads a sealed snapshot of every protocol DefiLlama tracks, screens out the ones whose token already trades and the wrapped, staked or versioned products of them, prices each remaining protocol's launch from its own category's traded comparables — TVL times a peer-shrunk category multiple, adjusted for seven-day momentum, tokenless maturity, chain breadth and TVL size (model comps-2), with an uncertainty band from each category's interquartile peer range on every row — and hands in a dashboard that ranks them by implied value with a concrete farm plan for every row, its gas priced per chain (Ethereum mainnet, L2 and high-throughput chains costed separately).

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <directory holding snapshot.json>
```

The program writes `out/board.json` (the ranked board), `out/data.js` (the dashboard's data), `out/dashboard/` and `out/screenshots/` (the page and its views), and `out/dossier.json` (the judge's summary, built with `vendor/makefun-board.ts`). Open `out/dashboard/index.html` in a browser to use the radar: the board is sortable and filterable, every row opens a detail view with its pricing arithmetic and farm plan, and the method is stated in full on its own tab.

---

<sub>Entered on [make.fun](https://make.fun/?ref=cgrvtwpw&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
