"""
export_json.py - run the engine and write the JSON files read by the web app.

    python engine/export_json.py                 # writes to web/public/data
    python engine/export_json.py --out some/dir

Files written:
    meta.json       generation time, last data date, verdict thresholds, windows, warnings
    series.json     daily history, columnar: {"dates": [...], "cols": {"VIX": [...], ...}}
    snapshot.json   latest value of each metric with percentiles / z-scores, premium statistics
    episodes.json   deepest term-structure inversions (for the optional comparison)
    surface.json    current single-day SPY option-chain snapshot (unavailable is explicit)
"""
import argparse
import json
from pathlib import Path

import pandas as pd

import pipeline as P
from fetch_surface import fetch_surface

DEFAULT_OUT = Path(__file__).resolve().parent.parent / "web" / "public" / "data"

# Metrics that get a "usual range" band in the charts (columns <metric>_lo_<window> / _hi_<window>).
BAND_METRICS = ["VIX", "spread_3m_1m", "SKEW", "VVIX", "IV_RV_gap"]

BASE_COLS = [
    "VIX9D", "VIX", "VIX3M", "VIX6M", "SKEW", "VVIX",
    "RV_21d_past", "spread_3m_1m", "IV_RV_gap", "VRP",
    "spot_vol_corr_20d", "spot_vol_corr_60d",
]


def _num(x):
    """float rounded to 3 decimals, or None for NaN."""
    return None if pd.isna(x) else round(float(x), 3)


def build_payloads(data: dict) -> dict:
    ts = data["ts"]
    bands = P.metric_bands(ts, BAND_METRICS)
    frame = ts.join(bands)[BASE_COLS + list(bands.columns)]

    series = {
        "dates": [d.strftime("%Y-%m-%d") for d in frame.index],
        "cols": {c: [_num(v) for v in frame[c]] for c in frame.columns},
    }

    metrics = {}
    for metric, row in data["snapshot"].iterrows():
        s = ts[metric].dropna()
        prev = s.iloc[-2] if len(s) > 1 else None
        metrics[metric] = {
            "asOf": pd.Timestamp(row["as_of"]).strftime("%Y-%m-%d"),
            "level": _num(row["level"]),
            "prev": _num(prev) if prev is not None else None,
            "change": _num(row["level"] - prev) if prev is not None else None,
            "pct1y": _num(row["pct_1y"]), "pct5y": _num(row["pct_5y"]),
            "z1y": _num(row["z_1y"]), "z5y": _num(row["z_5y"]),
        }

    premium = {}
    for metric in ("IV_RV_gap", "VRP"):
        s = ts[metric].dropna()
        premium[metric] = {
            "mean": _num(s.mean()),
            "positiveShare": _num((s > 0).mean()),
            "worst": {"date": s.idxmin().strftime("%Y-%m-%d"), "value": _num(s.min())},
        }

    correlations = {}
    for window in (20, 60):
        series_corr = ts[f"spot_vol_corr_{window}d"].dropna()
        correlations[f"spotVol{window}d"] = {
            "asOf": series_corr.index[-1].strftime("%Y-%m-%d") if len(series_corr) else None,
            "value": _num(series_corr.iloc[-1]) if len(series_corr) else None,
        }

    meta = {
        "generatedUtc": data["meta"]["fetched_utc"],
        "lastDate": data["meta"]["last_date"].strftime("%Y-%m-%d"),
        "refreshMinutes": P.REFRESH_MINUTES,
        "thresholds": {"low": P.VERDICT_LOW_PCT, "high": P.VERDICT_HIGH_PCT},
        "windows": P.WINDOWS,
        "warnings": data["meta"]["warnings"],
    }
    return {
        "meta.json": meta,
        "series.json": series,
        "snapshot.json": {"metrics": metrics, "premium": premium, "correlations": correlations},
        "episodes.json": P.find_stress_episodes(ts),
        "surface.json": fetch_surface(),
    }


def run(out: Path = DEFAULT_OUT) -> None:
    """Download, compute and write every JSON file into `out`."""
    out.mkdir(parents=True, exist_ok=True)
    for name, payload in build_payloads(P.get_data()).items():
        # allow_nan=False makes the script fail loudly instead of writing invalid JSON
        (out / name).write_text(json.dumps(payload, separators=(",", ":"), allow_nan=False), encoding="utf-8")
        print(f"wrote {out / name}  ({(out / name).stat().st_size / 1024:.0f} KB)")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=Path, default=DEFAULT_OUT)
    run(ap.parse_args().out)


if __name__ == "__main__":
    main()
