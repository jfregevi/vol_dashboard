"""Fetch and normalize a single-day implied-volatility surface from Yahoo Finance."""
from __future__ import annotations

import logging
from dataclasses import dataclass
from datetime import date, datetime, timezone
from math import isfinite
from statistics import median

import pandas as pd

LOGGER = logging.getLogger(__name__)

DEFAULT_SYMBOL = "SPY"
TENOR_TARGETS = (
    ("1w", 7), ("2w", 14), ("3w", 21), ("1m", 30), ("6w", 45),
    ("2m", 60), ("3m", 90), ("4m", 120), ("6m", 180),
)
MONEYNESS_MIN = 0.85
MONEYNESS_MAX = 1.15
MONEYNESS_STEP = 0.005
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
    "K/S = strike divided by spot; use OTM puts below 0.99, blend valid puts "
    "and calls from 0.99 to 1.01 by volume and spread, tapering to the OTM side "
    "at each band edge, and use OTM calls above 1.01."
)


def _grid() -> list[float]:
    count = round((MONEYNESS_MAX - MONEYNESS_MIN) / MONEYNESS_STEP)
    return [round(MONEYNESS_MIN + i * MONEYNESS_STEP, 3) for i in range(count + 1)]


@dataclass(frozen=True)
class OptionObservation:
    moneyness: float
    strike: float
    option_type: str
    iv_pct: float
    weight: float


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
                "marketPoints": [],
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
) -> list[OptionObservation]:
    if side not in {"calls", "puts"}:
        raise ValueError(f"Unsupported option side: {side}")
    required = {"strike", "bid", "ask", "impliedVolatility", "lastTradeDate", "openInterest", "volume"}
    if frame is None or frame.empty:
        return []
    if not required.issubset(frame.columns):
        LOGGER.warning("Skipping option quotes with missing columns: %s", sorted(required - set(frame.columns)))
        return []

    observations = []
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
        if not all(isfinite(value) for value in (strike, bid, ask, iv, open_interest, volume)) or traded is None:
            continue
        if strike <= 0 or bid <= 0 or ask < bid or not MIN_IV <= iv <= MAX_IV:
            continue
        if abs((snapshot_date - traded).days) > MAX_TRADE_AGE_DAYS:
            continue
        if open_interest < MIN_OPEN_INTEREST and volume < MIN_DAILY_VOLUME:
            continue
        mid = (bid + ask) / 2
        relative_spread = (ask - bid) / mid
        if relative_spread > MAX_RELATIVE_SPREAD:
            continue

        moneyness = strike / spot
        if side == "puts" and moneyness > ATM_MAX:
            continue
        if side == "calls" and moneyness < ATM_MIN:
            continue
        if MONEYNESS_MIN <= moneyness <= MONEYNESS_MAX:
            observations.append(OptionObservation(
                moneyness=moneyness,
                strike=strike,
                option_type="call" if side == "calls" else "put",
                iv_pct=iv * 100,
                weight=max(volume, 1.0) / max(relative_spread, 0.01),
            ))
    return sorted(observations, key=lambda quote: (quote.moneyness, quote.option_type))


def _aggregate_observations(
    observations: list[OptionObservation],
) -> list[tuple[float, float, float]]:
    grouped: dict[float, list[OptionObservation]] = {}
    for quote in observations:
        grouped.setdefault(quote.moneyness, []).append(quote)
    return [
        (
            moneyness,
            sum(quote.iv_pct * quote.weight for quote in quotes)
            / sum(quote.weight for quote in quotes),
            sum(quote.weight for quote in quotes),
        )
        for moneyness, quotes in sorted(grouped.items())
    ]


def _pchip_slopes(observations: list[tuple[float, float]]) -> list[float]:
    """Return shape-preserving cubic Hermite slopes for strictly increasing x values."""
    if len(observations) == 2:
        slope = (observations[1][1] - observations[0][1]) / (observations[1][0] - observations[0][0])
        return [slope, slope]

    intervals = [
        observations[index + 1][0] - observations[index][0]
        for index in range(len(observations) - 1)
    ]
    secants = [
        (observations[index + 1][1] - observations[index][1]) / intervals[index]
        for index in range(len(intervals))
    ]
    slopes = [0.0] * len(observations)

    for index in range(1, len(observations) - 1):
        previous, following = secants[index - 1], secants[index]
        if previous == 0 or following == 0 or previous * following < 0:
            continue
        left_weight = 2 * intervals[index] + intervals[index - 1]
        right_weight = intervals[index] + 2 * intervals[index - 1]
        slopes[index] = (left_weight + right_weight) / (
            left_weight / previous + right_weight / following
        )

    def endpoint_slope(h0: float, h1: float, d0: float, d1: float) -> float:
        slope = ((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1)
        if slope * d0 <= 0:
            return 0.0
        if d0 * d1 < 0 and abs(slope) > 3 * abs(d0):
            return 3 * d0
        return slope

    slopes[0] = endpoint_slope(intervals[0], intervals[1], secants[0], secants[1])
    slopes[-1] = endpoint_slope(intervals[-1], intervals[-2], secants[-1], secants[-2])
    return slopes


def _interpolate(
    grid: list[float],
    observations: list[tuple[float, float]],
) -> list[float | None]:
    """PCHIP-interpolate close quote runs without extrapolation or overshoot."""
    if not observations:
        return [None] * len(grid)
    ordered = sorted(observations)
    segments: list[list[tuple[float, float]]] = []
    for point in ordered:
        if not segments or point[0] - segments[-1][-1][0] > MAX_INTERPOLATION_GAP:
            segments.append([point])
        else:
            segments[-1].append(point)

    values: list[float | None] = [None] * len(grid)
    for segment in segments:
        if len(segment) == 1:
            for index, target in enumerate(grid):
                if abs(segment[0][0] - target) <= MONEYNESS_STEP / 2:
                    values[index] = segment[0][1]
            continue

        slopes = _pchip_slopes(segment)
        for index, target in enumerate(grid):
            if target < segment[0][0]:
                if segment[0][0] - target <= MONEYNESS_STEP / 2:
                    values[index] = segment[0][1]
                continue
            if target > segment[-1][0]:
                if target - segment[-1][0] <= MONEYNESS_STEP / 2:
                    values[index] = segment[-1][1]
                continue
            interval = next(
                (i for i in range(len(segment) - 1) if segment[i][0] <= target <= segment[i + 1][0]),
                None,
            )
            if interval is None:
                continue
            x0, y0 = segment[interval]
            x1, y1 = segment[interval + 1]
            width = x1 - x0
            position = (target - x0) / width
            if position == 0:
                values[index] = y0
                continue
            if position == 1:
                values[index] = y1
                continue
            t2 = position * position
            t3 = t2 * position
            values[index] = (
                (2 * t3 - 3 * t2 + 1) * y0
                + (t3 - 2 * t2 + position) * width * slopes[interval]
                + (-2 * t3 + 3 * t2) * y1
                + (t3 - t2) * width * slopes[interval + 1]
            )
    return values


def _fit_side(
    grid: list[float],
    observations: list[OptionObservation],
) -> list[float | None]:
    aggregated = _aggregate_observations(observations)
    cleaned = _despike_observations([(moneyness, iv_pct) for moneyness, iv_pct, _ in aggregated])
    return _interpolate(grid, cleaned)


def _atm_blend_weight(observations: list[OptionObservation]) -> float:
    return sum(
        quote.weight
        for quote in observations
        if ATM_MIN <= quote.moneyness <= ATM_MAX
    )


def _market_points(observations: list[OptionObservation]) -> list[dict]:
    return [
        {
            "moneyness": round(quote.moneyness, 6),
            "strike": quote.strike,
            "optionType": quote.option_type,
            "ivPct": quote.iv_pct,
        }
        for quote in observations
    ]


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
        call_observations = _side_observations(chain.get("calls"), spot, snapshot_date, "calls")
        put_observations = _side_observations(chain.get("puts"), spot, snapshot_date, "puts")
        calls = _fit_side(grid, call_observations)
        puts = _fit_side(grid, put_observations)
        call_weight = _atm_blend_weight(call_observations)
        put_weight = _atm_blend_weight(put_observations)
        smile = []
        for moneyness, call, put in zip(grid, calls, puts):
            if moneyness < ATM_MIN:
                smile.append(put)
            elif moneyness > ATM_MAX:
                smile.append(call)
            else:
                atm_position = (moneyness - ATM_MIN) / (ATM_MAX - ATM_MIN)
                if call_weight > 0 and put_weight > 0:
                    call_share_at_center = call_weight / (call_weight + put_weight)
                    if atm_position <= 0.5:
                        blend_call_weight = call_share_at_center * atm_position * 2
                    else:
                        blend_call_weight = call_share_at_center + (
                            1 - call_share_at_center
                        ) * (atm_position - 0.5) * 2
                    blend_put_weight = 1 - blend_call_weight
                else:
                    blend_put_weight, blend_call_weight = put_weight, call_weight
                valid_atm = [
                    (value, weight)
                    for value, weight in (
                        (put, blend_put_weight),
                        (call, blend_call_weight),
                    )
                    if value is not None and weight > 0
                ]
                if not valid_atm:
                    valid_atm = [
                        (value, weight)
                        for value, weight in ((put, put_weight), (call, call_weight))
                        if value is not None and weight > 0
                    ]
                total_weight = sum(weight for _, weight in valid_atm)
                smile.append(
                    sum(value * weight for value, weight in valid_atm) / total_weight
                    if total_weight
                    else None
                )
        matrix.append(smile)
        smiles.append({
            **tenor,
            "smileIvPct": smile,
            "marketPoints": _market_points(sorted(
                call_observations + put_observations,
                key=lambda quote: (quote.moneyness, quote.option_type),
            )),
        })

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
