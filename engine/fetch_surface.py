"""Fetch and normalize a single-day implied-volatility surface from Yahoo Finance."""
from __future__ import annotations

import logging
from datetime import date, datetime, timezone
from math import isfinite
from statistics import median

import pandas as pd

LOGGER = logging.getLogger(__name__)

DEFAULT_SYMBOL = "SPY"
TENOR_TARGETS = (("1w", 7), ("1m", 30), ("2m", 60), ("3m", 90), ("6m", 180))
MONEYNESS_MIN = 0.85
MONEYNESS_MAX = 1.15
MONEYNESS_STEP = 0.01
ATM_MIN = 0.99
ATM_MAX = 1.01
MAX_INTERPOLATION_GAP = 0.06
MAX_RELATIVE_SPREAD = 0.25
MAX_TRADE_AGE_DAYS = 5
MIN_OPEN_INTEREST = 10
MIN_DAILY_VOLUME = 5
MIN_IV = 0.05
MAX_IV = 0.90
MONEYNESS_CONVENTION = (
    "K/S = strike divided by spot; use OTM puts below 0.99, average valid puts "
    "and calls from 0.99 to 1.01, and use OTM calls above 1.01."
)


def _grid() -> list[float]:
    count = round((MONEYNESS_MAX - MONEYNESS_MIN) / MONEYNESS_STEP)
    return [round(MONEYNESS_MIN + i * MONEYNESS_STEP, 2) for i in range(count + 1)]


def _empty_surface(
    symbol: str = DEFAULT_SYMBOL,
    message: str = "No reliable options-chain data is available for this snapshot.",
    spot: float | None = None,
    snapshot_date: str | None = None,
    snapshot_timestamp: str | None = None,
) -> dict:
    grid = _grid()
    tenors = [
        {"label": label, "targetDte": target, "expiration": None, "dte": None}
        for label, target in TENOR_TARGETS
    ]
    return {
        "available": False,
        "symbol": symbol,
        "spot": spot,
        "snapshotDate": snapshot_date,
        "snapshotTimestamp": snapshot_timestamp,
        "moneynessConvention": MONEYNESS_CONVENTION,
        "moneynessGrid": grid,
        "tenors": tenors,
        "ivPct": [[None] * len(grid) for _ in tenors],
        "smiles": [
            {
                **tenor,
                "smileIvPct": [None] * len(grid),
            }
            for tenor in tenors
        ],
        "message": message,
    }


def _normalise_date(value) -> date | None:
    if value is None or pd.isna(value):
        return None
    return pd.Timestamp(value).date()


def select_expirations(expirations, snapshot_date: date) -> list[dict]:
    """Choose distinct available expirations nearest each requested tenor."""
    candidates = []
    for value in expirations:
        expiry = _normalise_date(value)
        if expiry is None:
            continue
        dte = (expiry - snapshot_date).days
        if dte > 0:
            candidates.append((expiry, dte))
    candidates.sort()

    selected = []
    used = set()
    for label, target_dte in TENOR_TARGETS:
        choices = [item for item in candidates if item[0] not in used]
        nearest = min(choices, key=lambda item: abs(item[1] - target_dte)) if choices else None
        if nearest is None:
            selected.append({"label": label, "targetDte": target_dte, "expiration": None, "dte": None})
            continue
        expiry, dte = nearest
        used.add(expiry)
        selected.append({
            "label": label,
            "targetDte": target_dte,
            "expiration": expiry.isoformat(),
            "dte": dte,
        })
    return selected


def _despike_observations(observations: list[tuple[float, float]]) -> list[tuple[float, float]]:
    cleaned = list(observations)
    for index in range(1, len(observations) - 1):
        previous, current, following = observations[index - 1:index + 2]
        if current[0] - previous[0] > MAX_INTERPOLATION_GAP:
            continue
        if following[0] - current[0] > MAX_INTERPOLATION_GAP:
            continue
        local_median = median((previous[1], current[1], following[1]))
        if abs(current[1] - local_median) > max(5.0, local_median * 0.20):
            cleaned[index] = (current[0], local_median)
    return cleaned


def _side_observations(
    frame: pd.DataFrame,
    spot: float,
    snapshot_date: date,
    side: str,
) -> list[tuple[float, float]]:
    if side not in {"calls", "puts"}:
        raise ValueError(f"Unsupported option side: {side}")
    required = {"strike", "bid", "ask", "impliedVolatility", "lastTradeDate", "openInterest", "volume"}
    if frame is None or frame.empty:
        return []
    if not required.issubset(frame.columns):
        LOGGER.warning("Skipping option quotes with missing columns: %s", sorted(required - set(frame.columns)))
        return []

    by_moneyness: dict[float, list[float]] = {}
    for _, quote in frame.iterrows():
        try:
            strike = float(quote["strike"])
            bid = float(quote["bid"])
            ask = float(quote["ask"])
            iv = float(quote["impliedVolatility"])
            traded = _normalise_date(quote["lastTradeDate"])
            open_interest = float(quote["openInterest"]) if pd.notna(quote["openInterest"]) else 0
            volume = float(quote["volume"]) if pd.notna(quote["volume"]) else 0
        except (TypeError, ValueError):
            continue
        if not all(isfinite(value) for value in (strike, bid, ask, iv)) or traded is None:
            continue
        if strike <= 0 or bid <= 0 or ask < bid or not MIN_IV <= iv <= MAX_IV:
            continue
        if abs((snapshot_date - traded).days) > MAX_TRADE_AGE_DAYS:
            continue
        if open_interest < MIN_OPEN_INTEREST and volume < MIN_DAILY_VOLUME:
            continue
        mid = (bid + ask) / 2
        if (ask - bid) / mid > MAX_RELATIVE_SPREAD:
            continue

        moneyness = strike / spot
        if side == "puts" and moneyness > ATM_MAX:
            continue
        if side == "calls" and moneyness < ATM_MIN:
            continue
        if MONEYNESS_MIN - MAX_INTERPOLATION_GAP <= moneyness <= MONEYNESS_MAX + MAX_INTERPOLATION_GAP:
            by_moneyness.setdefault(moneyness, []).append(iv * 100)
    observations = sorted((m, median(values)) for m, values in by_moneyness.items())
    return _despike_observations(observations)


def _interpolate(grid: list[float], observations: list[tuple[float, float]]) -> list[float | None]:
    if not observations:
        return [None] * len(grid)
    values = []
    for target in grid:
        nearest = min(observations, key=lambda point: abs(point[0] - target))
        if abs(nearest[0] - target) <= MONEYNESS_STEP / 2:
            values.append(nearest[1])
            continue

        lower = next((point for point in reversed(observations) if point[0] < target), None)
        upper = next((point for point in observations if point[0] > target), None)
        if lower is None or upper is None or upper[0] - lower[0] > MAX_INTERPOLATION_GAP:
            values.append(None)
            continue
        weight = (target - lower[0]) / (upper[0] - lower[0])
        values.append(lower[1] + weight * (upper[1] - lower[1]))
    return values


def build_surface_snapshot(
    symbol: str,
    spot: float,
    snapshot_date: date,
    snapshot_timestamp: str,
    expirations,
    chains: dict[str, dict[str, pd.DataFrame]],
    partial_errors: list[str] | None = None,
) -> dict:
    """Build the regular moneyness grid from already-fetched option-chain frames."""
    if not isfinite(spot) or spot <= 0:
        return _empty_surface(symbol, "Underlying spot price is unavailable.")

    selected = select_expirations(expirations, snapshot_date)
    grid = _grid()
    matrix = []
    smiles = []
    for tenor in selected:
        chain = chains.get(tenor["expiration"], {}) if tenor["expiration"] else {}
        calls = _interpolate(
            grid, _side_observations(chain.get("calls"), spot, snapshot_date, "calls")
        )
        puts = _interpolate(
            grid, _side_observations(chain.get("puts"), spot, snapshot_date, "puts")
        )
        smile = []
        for moneyness, call, put in zip(grid, calls, puts):
            if moneyness < ATM_MIN:
                smile.append(put)
            elif moneyness > ATM_MAX:
                smile.append(call)
            else:
                valid_atm = [value for value in (put, call) if value is not None]
                smile.append(sum(valid_atm) / len(valid_atm) if valid_atm else None)
        matrix.append(smile)
        smiles.append({**tenor, "smileIvPct": smile})

    available = any(value is not None for row in matrix for value in row)
    result = {
        "available": available,
        "symbol": symbol,
        "spot": round(float(spot), 4),
        "snapshotDate": snapshot_date.isoformat(),
        "snapshotTimestamp": snapshot_timestamp,
        "moneynessConvention": MONEYNESS_CONVENTION,
        "moneynessGrid": grid,
        "tenors": selected,
        "ivPct": matrix,
        "smiles": smiles,
    }
    if partial_errors:
        result["message"] = (
            "Some selected expirations could not be loaded: " + ", ".join(partial_errors)
        )
    elif not available:
        result["message"] = "No reliable option quotes were available for the selected expirations."
    return result


def fetch_surface(symbol: str = DEFAULT_SYMBOL) -> dict:
    """Fetch a current snapshot; source/API failures are reported without failing other exports."""
    try:
        import yfinance as yf
    except ImportError as exc:
        LOGGER.warning("Surface snapshot unavailable because yfinance is not installed: %s", exc)
        return _empty_surface(message="Surface data is unavailable: install the engine requirements and refresh.")

    try:
        ticker = yf.Ticker(symbol)
        history = ticker.history(period="5d", interval="1d", auto_adjust=False)
        if history.empty or "Close" not in history:
            return _empty_surface(symbol, f"No recent spot-price data is available for {symbol}.")
        spot = float(history["Close"].dropna().iloc[-1])
        snapshot_date = _normalise_date(history["Close"].dropna().index[-1])
        if snapshot_date is None:
            return _empty_surface(symbol, f"No recent spot-price data is available for {symbol}.")
        expirations = ticker.options
    except Exception as exc:
        LOGGER.warning("Could not fetch %s surface snapshot (%s): %s", symbol, type(exc).__name__, exc)
        return _empty_surface(symbol, "Live options data is temporarily unavailable; refresh the snapshot later.")

    selected = select_expirations(expirations, snapshot_date)
    chains = {}
    partial_errors = []
    for expiry in sorted({tenor["expiration"] for tenor in selected if tenor["expiration"]}):
        try:
            chain = ticker.option_chain(expiry)
            chains[expiry] = {"calls": chain.calls, "puts": chain.puts}
        except Exception as exc:
            LOGGER.warning("Could not fetch %s option chain for %s (%s): %s",
                           symbol, expiry, type(exc).__name__, exc)
            partial_errors.append(expiry)

    captured = datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
    return build_surface_snapshot(
        symbol, spot, snapshot_date, captured, expirations, chains, partial_errors
    )
