"""
pipeline.py - data download, volatility indicators and historical statistics.

This file has no UI code: it only turns raw Cboe CSV files into clean tables.
You can run it on its own to check the data before launching the app:

    python pipeline.py

What it produces (see get_data() at the bottom):
    ts        one row per trading day: VIX family, SKEW, VVIX, SPX, spreads, realized vol, VRP
    stats     rolling percentiles and z-scores of the main metrics (1-year and 5-year windows)
    snapshot  the latest value of each metric with its percentiles / z-scores (feeds the KPI table)
    meta      when the data was fetched, last data date, and any warnings
"""
from __future__ import annotations

import io
import os
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd
import requests
from numpy.lib.stride_tricks import sliding_window_view

# =============================================================================
# 1. SETTINGS (everything you may want to tweak is here)
# =============================================================================

# Cboe publishes the full history of its indices as free CSV files at this address.
BASE_URL = "https://cdn.cboe.com/api/global/us_indices/daily_prices"

# Series to download. File name pattern: {BASE_URL}/{NAME}_History.csv
#   VIX9D / VIX / VIX3M / VIX6M : implied vol of S&P 500 options at 9d / 30d / 3m / 6m
#   SKEW                        : Cboe tail-risk (skew) index
#   VVIX                        : implied vol of VIX options ("vol of vol")
#   SPX                         : S&P 500 index level (used for realized volatility)
SERIES = ["VIX9D", "VIX", "VIX3M", "VIX6M", "SKEW", "VVIX", "SPX"]


# Refresh interval advertised in the app (in minutes). Default = once a day.
# The real schedule is the cron line in .github/workflows/refresh.yml.
REFRESH_MINUTES = int(os.getenv("VOL_REFRESH_MINUTES", "1440"))

# Every successful download is saved here. If Cboe is unreachable later,
# the app falls back to these files instead of crashing.
CACHE_DIR = Path(os.getenv("VOL_CACHE_DIR", Path(__file__).parent / "data" / "cache"))

# Look-back windows for percentiles / z-scores, in trading days (252 ~ 1 year).
WINDOWS = {"1y": 252, "5y": 1260}

# Metrics for which we compute percentiles and z-scores.
STAT_METRICS = ["VIX", "spread_3m_1m", "SKEW", "VVIX", "IV_RV_gap", "VRP"]

# Cboe's CDN may reject requests that do not look like a browser.
HTTP_HEADERS = {"User-Agent": "Mozilla/5.0 (vol-dashboard personal project)"}


# =============================================================================
# 2. DOWNLOAD AND PARSE
# =============================================================================

def parse_cboe_csv(text: str, name: str) -> pd.Series:
    """Turn the text of a Cboe *_History.csv into a Series of daily closing levels.

    Two file layouts exist:
      - OHLC files (VIX, VIX3M...): columns DATE, OPEN, HIGH, LOW, CLOSE -> we keep CLOSE
      - single-value files (SKEW, VVIX, SPX): columns DATE, <NAME>      -> we keep that column
    Some Cboe files also start with a few description lines, so we first locate the
    line that begins with "DATE" and ignore everything above it.
    """
    lines = text.splitlines()
    header_idx = next(i for i, line in enumerate(lines) if line.strip().upper().startswith("DATE"))
    df = pd.read_csv(io.StringIO("\n".join(lines[header_idx:])))
    df.columns = [c.strip().upper() for c in df.columns]

    # Dates are written MM/DD/YYYY. A strict format makes the code fail loudly (instead of
    # silently mixing day and month) if Cboe ever changes it.
    df["DATE"] = pd.to_datetime(df["DATE"], format="%m/%d/%Y")

    value_col = "CLOSE" if "CLOSE" in df.columns else next(c for c in df.columns if c != "DATE")
    s = pd.to_numeric(df.set_index("DATE")[value_col], errors="coerce").dropna()
    s = s[~s.index.duplicated(keep="last")].sort_index()
    return s.rename(name)


def load_series(name: str) -> tuple[pd.Series, str | None]:
    """Download one series. Returns (series, warning).

    warning is None when the live download worked, otherwise a message explaining
    that the local cache was used instead.
    """
    cache_file = CACHE_DIR / f"{name}.csv"
    try:
        response = requests.get(f"{BASE_URL}/{name}_History.csv", headers=HTTP_HEADERS, timeout=30)
        response.raise_for_status()                 # raises on 403 / 404 / 500...
        series = parse_cboe_csv(response.text, name)  # raises if the layout changed
        CACHE_DIR.mkdir(parents=True, exist_ok=True)
        cache_file.write_text(response.text, encoding="utf-8")  # only saved if parsing worked
        return series, None
    except Exception as exc:
        if not cache_file.exists():
            raise RuntimeError(
                f"Could not download {name} and no local cache exists ({type(exc).__name__}: {exc})"
            ) from exc
        series = parse_cboe_csv(cache_file.read_text(encoding="utf-8"), name)
        return series, f"{name}: live download failed ({type(exc).__name__}), using cached copy"


def load_raw() -> tuple[pd.DataFrame, list[str]]:
    """Download every series and align them on one date index (outer join)."""
    columns, warnings = [], []
    for name in SERIES:
        series, warning = load_series(name)
        columns.append(series)
        if warning:
            warnings.append(warning)
    # outer join: keep every date, leave NaN where a series did not exist yet
    # (e.g. VIX3M starts in 2009). sort=True keeps the index in chronological order.
    return pd.concat(columns, axis=1, sort=True), warnings


# =============================================================================
# 3. INDICATORS
# =============================================================================

def build_dataset(raw: pd.DataFrame) -> pd.DataFrame:
    """Add spreads, realized volatility and the variance risk premium to the raw table."""
    ts = raw.copy()

    # --- Realized volatility ---------------------------------------------------
    # Computed on the S&P 500's own trading calendar (SPX starts in 1975, before the VIX),
    # then aligned on the VIX dates below.
    spx = ts["SPX"].dropna()
    log_ret = np.log(spx / spx.shift(1))                       # daily log returns
    rv_21 = log_ret.rolling(21).std() * np.sqrt(252) * 100     # ~1 month, annualised, in %
    rv_63 = log_ret.rolling(63).std() * np.sqrt(252) * 100     # ~3 months

    ts["RV_21d_past"] = rv_21        # vol realized over the 21 days ENDING on this date
    ts["RV_63d_past"] = rv_63
    # vol realized over the 21 days FOLLOWING this date: what the VIX was "predicting".
    # shift(-21) pulls the value from 21 trading days later, so the last 21 days are NaN.
    ts["RV_21d_fwd"] = rv_21.shift(-21)

    # From here on, only keep days where the VIX exists (1990 onwards).
    ts = ts.dropna(subset=["VIX"])

    # --- Term-structure spreads --------------------------------------------------
    # spread_3m_1m: positive = contango (calm), negative = backwardation (stress)
    ts["spread_3m_1m"] = ts["VIX3M"] - ts["VIX"]
    ts["spread_6m_3m"] = ts["VIX6M"] - ts["VIX3M"]
    # CAUTION, opposite sign: positive here means 9-day vol ABOVE 30-day vol = short-term stress
    ts["spread_9d_1m"] = ts["VIX9D"] - ts["VIX"]

    # --- Implied vs realized -----------------------------------------------------
    # Known today: implied minus the vol that just happened.
    ts["IV_RV_gap"] = ts["VIX"] - ts["RV_21d_past"]
    # Variance risk premium proxy: implied minus the vol that actually FOLLOWED.
    # Only known 21 trading days later, hence NaN for the most recent month.
    ts["VRP"] = ts["VIX"] - ts["RV_21d_fwd"]
    return ts


# =============================================================================
# 4. HISTORICAL STATISTICS (percentile and z-score)
# =============================================================================

def rolling_percentile(s: pd.Series, window: int) -> pd.Series:
    """Percentile rank (0-100) of each value within the `window` observations ending on it.

    Reads: "on what share of the last `window` days was the metric <= today's value?"
    Gaps (NaN) are dropped first, so a missing day in one series cannot wipe out the whole
    window (this was the cause of the NaN problem in the notebook).
    Vectorised with sliding windows: orders of magnitude faster than rolling().apply().
    """
    values = s.dropna()
    if len(values) < window:
        return pd.Series(np.nan, index=s.index)
    x = values.to_numpy(dtype=float)
    windows = sliding_window_view(x, window)            # row i = the `window` values ending at i+window-1
    current = x[window - 1:, None]                      # the value each window ends on
    pct = (windows <= current).mean(axis=1) * 100
    return pd.Series(pct, index=values.index[window - 1:]).reindex(s.index)


def rolling_zscore(s: pd.Series, window: int) -> pd.Series:
    """Distance from the trailing mean, in standard deviations (same gap handling)."""
    values = s.dropna()
    roll = values.rolling(window)
    return ((values - roll.mean()) / roll.std()).reindex(s.index)


def build_stats(ts: pd.DataFrame) -> pd.DataFrame:
    """Percentile and z-score of every metric over every window. Columns look like
    'VIX_pct_1y', 'VIX_z_5y', 'SKEW_pct_1y'..."""
    out = {}
    for metric in STAT_METRICS:
        for label, window in WINDOWS.items():
            out[f"{metric}_pct_{label}"] = rolling_percentile(ts[metric], window)
            out[f"{metric}_z_{label}"] = rolling_zscore(ts[metric], window)
    return pd.DataFrame(out)


def make_snapshot(ts: pd.DataFrame, stats: pd.DataFrame) -> pd.DataFrame:
    """Latest available value of each metric, with its percentiles and z-scores.
    Series can end on different dates (VRP lags by a month), hence the 'as_of' column."""
    rows = {}
    for metric in STAT_METRICS:
        s = ts[metric].dropna()
        row = {"as_of": s.index[-1], "level": s.iloc[-1]}
        for label in WINDOWS:
            for kind in ("pct", "z"):
                col = stats[f"{metric}_{kind}_{label}"].dropna()
                row[f"{kind}_{label}"] = col.iloc[-1] if len(col) else np.nan
        rows[metric] = row
    return pd.DataFrame.from_dict(rows, orient="index")


# =============================================================================
# 5. DASHBOARD HELPERS (verdict convention, premium range, stress episodes)
# =============================================================================

# Verdict convention shared with the web app (written to meta.json):
# a value below the LOW percentile of its window is "low", above the HIGH percentile "high".
VERDICT_LOW_PCT = 20
VERDICT_HIGH_PCT = 80


def metric_bands(ts: pd.DataFrame, metrics: list[str]) -> pd.DataFrame:
    """Trailing "usual range" of each metric: rolling LOW/HIGH percentile bands, per window.
    Columns: '<metric>_lo_1y', '<metric>_hi_1y', ... Gaps are dropped first, as in rolling_percentile()."""
    out = {}
    for metric in metrics:
        series = ts[metric].dropna()
        for label, window in WINDOWS.items():
            roll = series.rolling(window)
            out[f"{metric}_lo_{label}"] = roll.quantile(VERDICT_LOW_PCT / 100).reindex(ts.index)
            out[f"{metric}_hi_{label}"] = roll.quantile(VERDICT_HIGH_PCT / 100).reindex(ts.index)
    return pd.DataFrame(out)


def find_stress_episodes(ts: pd.DataFrame, n: int = 5, min_gap: int = 60) -> list[dict]:
    """The n deepest inversions of the term structure (most negative VIX3M - VIX), at least
    `min_gap` trading days apart so that one episode is not listed twice. Only dates where all
    four points of the curve exist (VIX9D starts in 2011) are eligible. Picked from the data:
    no event names are assumed."""
    curve = ["VIX9D", "VIX", "VIX3M", "VIX6M"]
    eligible = ts.dropna(subset=curve + ["spread_3m_1m"])
    spread = eligible["spread_3m_1m"].copy()
    picked = []
    while len(picked) < n and spread.notna().any():
        date = spread.idxmin()
        if spread[date] >= 0:          # only genuine inversions
            break
        picked.append(date)
        pos = eligible.index.get_loc(date)
        spread.iloc[max(0, pos - min_gap): pos + min_gap + 1] = np.nan
    picked.sort(reverse=True)           # most recent first
    return [
        {"date": d.strftime("%Y-%m-%d"),
         "spread": round(float(eligible.loc[d, "spread_3m_1m"]), 2),
         # curve points: [VIX9D, VIX, VIX3M, VIX6M]
         "curve": [round(float(eligible.loc[d, c]), 2) for c in curve]}
        for d in picked
    ]


# =============================================================================
# 6. ENTRY POINT USED BY THE EXPORT SCRIPT
# =============================================================================

def get_data() -> dict:
    """Download everything and compute every table the dashboard needs."""
    raw, warnings = load_raw()
    ts = build_dataset(raw)
    stats = build_stats(ts)
    return {
        "ts": ts,
        "stats": stats,
        "snapshot": make_snapshot(ts, stats),
        "meta": {
            "fetched_utc": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
            "last_date": ts.index.max(),
            "warnings": warnings,
        },
    }


if __name__ == "__main__":
    # Quick sanity check from the terminal: python pipeline.py
    data = get_data()
    ts = data["ts"]
    print("Last data date:", data["meta"]["last_date"].date())
    print("Warnings:", data["meta"]["warnings"] or "none")
    print("\nFirst valid date per column:")
    print(ts.apply(lambda s: s.first_valid_index()).dt.date.to_string())
    print("\nSnapshot:")
    print(data["snapshot"].round(2).to_string())
