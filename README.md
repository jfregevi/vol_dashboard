# Volatility Dashboard

React app (Vite + TypeScript + Recharts + KaTeX) reading JSON produced by a small Python engine.
Data: Cboe public historical index files (VIX9D, VIX, VIX3M, VIX6M, SKEW, VVIX, SPX). No account needed.

Pages: **1 Overview · 2 Key indicators · 3 Regime · 4 Premium · 5 Context · 6 Surface · Help** (hash routes `#/`, `#/indicators`, `#/regime`, `#/premium`, `#/context[/METRIC]`, `#/surface`, `#/help[/section]`).

```
engine/    Python: download, indicators, percentiles -> JSON
  pipeline.py        downloads Cboe CSVs, computes spreads, realized vol, premium, spot/vol correlation, percentiles, bands
  fetch_surface.py  fetches and filters a single-day SPY option-chain snapshot
  export_json.py     writes web/public/data/{meta,series,snapshot,episodes,surface}.json
  watch.py           re-runs the export every VOL_REFRESH_MINUTES
web/       React app (reads the JSON, no backend)
  src/content.ts     ALL texts (page intros, indicator cards, Help with formulas)
  src/pages/         one file per page
.github/workflows/refresh.yml   scheduled rebuild + deploy to GitHub Pages
```

## Run locally (Anaconda prompt, environment with Python and Node 18+)
```bash
pip install -r engine/requirements.txt
cd web
npm install
npm start          # refreshes the data, then launches the app (http://localhost:5173)
```

## Keeping the data fresh
The app only displays the JSON files; nothing refreshes them by itself unless you run the engine.
- **Locally, one-off**: `npm start` (or `npm run data`, then reload the page).
- **Locally, automatic**: in a second terminal, `npm run watch-data` re-exports every `VOL_REFRESH_MINUTES`
  (default 1440; Windows cmd: `set VOL_REFRESH_MINUTES=60`). The open page checks every 5 minutes and reloads by itself.
- **Online**: deploy to GitHub Pages; the workflow runs on the `cron` line of `.github/workflows/refresh.yml`.
  The hour there is UTC and only matters online. Keep `VOL_REFRESH_MINUTES` in that file consistent (it is only the label in the footer).

## Deploy (GitHub Pages)
Push to GitHub, then Settings > Pages > Source: **GitHub Actions**. Not tested here: the first run may need that setting.

## Conventions (also in the app, Help > "Conventions used here")
- Verdict = percentile over the reference window (1Y default): below the 20th = low, above the 80th = high.
  Change `VERDICT_LOW_PCT` / `VERDICT_HIGH_PCT` in `engine/pipeline.py`; the app reads them from `meta.json`.
- Premium verdict uses VIX minus realized vol of the last 21 days (known today); the realized premium (VIX minus the following 21 days) is optional on the chart.
- Overview spot/vol correlations use rolling 20- and 60-day correlations of SPX log returns with VIX percentage changes.
- Regime = sign of VIX3M − VIX. Stress episodes = deepest inversions found in the data, no event names.
- Surface shows a single-day Yahoo Finance SPY option-chain snapshot by default, using OTM puts/calls with a volume/spread-weighted ATM blend that tapers to each OTM side at the band edges. Its 3D surface and fitted smile use a 61-point 0.85–1.15 K/S grid and nine distinct tenor targets; the 2D chart also shows the cleaned OTM strike quotes. There is no historical comparison, and no rich/cheap structures are inferred. `surface.json` explicitly reports unavailable data when quotes cannot be fetched or validated.

## Tests
```bash
python -m unittest engine.test_pipeline
python -m unittest engine.test_surface
python engine/export_json.py --out /tmp/data
cd web && VOL_TEST_DATA=/tmp/data npm test      # renders every page and exercises the interactions (jsdom)
```
The tests check behaviour, not looks: check the visuals in a browser.

## Notes
- `npm audit` reports issues in development tools only (Vite dev server, Vitest); `npm audit --omit=dev` is clean. Do not run `npm audit fix --force`.
- Recharts 2.x is used; its maintainers recommend 3.x.
