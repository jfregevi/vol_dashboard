# Volatility Dashboard

An interactive dashboard for monitoring **S&P 500 implied volatility**, market regimes, and option surface dynamics. Built with a lightweight Python data pipeline and a React frontend—no backend server, database, or paid API keys required.

> 📄 **Methodology & Quantitative Foundations:** See **[`docs/paper.pdf`](docs/paper.pdf)** for the mathematical definitions, VIX replication formulas, variance risk premium analysis, and market intuition behind the dashboard.

## Data Sources

- **Historical Volatility & Index Series (Cboe public CSVs):** `SPX`, `VIX9D`, `VIX`, `VIX3M`, `VIX6M`, `SKEW`, and `VVIX` (1990–present), processed in [`engine/pipeline.py`](engine/pipeline.py).
- **Options Chain Snapshot (Yahoo Finance):** Daily `SPY` option quotes used to construct the current implied-volatility smile and 3D surface, handled in [`engine/fetch_surface.py`](engine/fetch_surface.py).

## Dashboard Views

| View | Description | Code |
| --- | --- | --- |
| **Overview** | Current market readings, regime status, and summary signals | [`OverviewPage.tsx`](web/src/pages/OverviewPage.tsx) |
| **Key Indicators** | Historical time series for VIX, SKEW, VVIX, and spot–volatility correlation | [`IndicatorsPage.tsx`](web/src/pages/IndicatorsPage.tsx) |
| **Regime** | Implied-volatility term structure (`VIX9D` to `VIX6M`) and backwardation episodes | [`RegimePage.tsx`](web/src/pages/RegimePage.tsx) |
| **Premium** | Variance risk premium comparing VIX against 21-day realized volatility | [`PremiumPage.tsx`](web/src/pages/PremiumPage.tsx) |
| **Context** | Rolling historical percentiles and z-scores across multiple lookback windows | [`ContextPage.tsx`](web/src/pages/ContextPage.tsx) |
| **Surface** | Single-day `SPY` implied-volatility smile (2D) and term-structure surface (3D) | [`SurfacePage.tsx`](web/src/pages/SurfacePage.tsx) |
| **Help** | In-app definitions, formulas, and reading guides | [`content.ts`](web/src/content.ts) |

## Project Structure

```text
engine/
  pipeline.py       Downloads Cboe series and computes volatility metrics & regimes
  fetch_surface.py  Fetches and filters the daily SPY options chain snapshot
  export_json.py    Exports static JSON files to web/public/data/
web/
  src/pages/        React components for each dashboard view
  src/content.ts    Indicator descriptions and Help documentation
docs/
  paper.pdf         Quantitative foundations and methodology paper
.github/workflows/
  refresh.yml       Automated daily data refresh and GitHub Pages deployment
```

## Run Locally

**Prerequisites:** Python 3.10+ and Node.js 18+.

```bash
# 1. Install Python dependencies
pip install -r engine/requirements.txt

# 2. Install frontend dependencies, refresh data, and start the dev server
cd web
npm install
npm start
```

The dashboard will be available at `http://localhost:5173`. To refresh the JSON data manually without starting the server, run `npm run data` from `web/` (see [`engine/export_json.py`](engine/export_json.py)).

## Automated Updates

A scheduled GitHub Actions workflow ([`.github/workflows/refresh.yml`](.github/workflows/refresh.yml)) automatically fetches the latest Cboe data and SPY option snapshot, regenerates the static JSON files, and deploys the updated dashboard to GitHub Pages.