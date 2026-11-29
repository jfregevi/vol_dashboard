import unittest
from datetime import date, timedelta
from unittest.mock import patch

import pandas as pd

from engine.fetch_surface import (
    _despike_observations,
    _interpolate,
    _side_observations,
    build_surface_snapshot,
    fetch_surface,
    select_expirations,
)


class SurfaceDataTests(unittest.TestCase):
    def setUp(self):
        self.snapshot_date = date(2026, 1, 2)

    def test_expirations_are_mapped_to_distinct_nearest_tenors(self):
        expirations = [
            (self.snapshot_date + timedelta(days=dte)).isoformat()
            for dte in (8, 31, 62, 92, 181)
        ]

        selected = select_expirations(expirations, self.snapshot_date)

        self.assertEqual([tenor["dte"] for tenor in selected], [8, 31, 62, 92, 181])
        self.assertEqual(len({tenor["expiration"] for tenor in selected}), 5)

    def test_bad_or_stale_quotes_are_excluded(self):
        frame = pd.DataFrame([
            {"strike": 98, "bid": 1.0, "ask": 1.1, "impliedVolatility": 0.20,
             "lastTradeDate": self.snapshot_date, "openInterest": 100, "volume": 10},
            {"strike": 100, "bid": 0.0, "ask": 0.1, "impliedVolatility": 0.21,
             "lastTradeDate": self.snapshot_date, "openInterest": 100, "volume": 10},
            {"strike": 98.5, "bid": 1.0, "ask": 1.7, "impliedVolatility": 0.22,
             "lastTradeDate": self.snapshot_date, "openInterest": 100, "volume": 10},
            {"strike": 99, "bid": 1.0, "ask": 1.1, "impliedVolatility": 0.91,
             "lastTradeDate": self.snapshot_date, "openInterest": 100, "volume": 10},
            {"strike": 99.5, "bid": 1.0, "ask": 1.1, "impliedVolatility": 0.049,
             "lastTradeDate": self.snapshot_date, "openInterest": 100, "volume": 10},
            {"strike": 99.7, "bid": 1.0, "ask": 1.1, "impliedVolatility": 0.24,
             "lastTradeDate": self.snapshot_date - timedelta(days=10), "openInterest": 100, "volume": 10},
            {"strike": 99.8, "bid": 1.0, "ask": 1.1, "impliedVolatility": 0.24,
             "lastTradeDate": self.snapshot_date, "openInterest": 2, "volume": 0},
        ])

        observations = _side_observations(frame, 100, self.snapshot_date, "puts")

        self.assertEqual(observations, [(0.98, 20.0)])

    def test_only_otm_side_is_kept_outside_the_atm_band(self):
        frame = pd.DataFrame([
            {"strike": strike, "bid": 1.0, "ask": 1.1, "impliedVolatility": 0.20,
             "lastTradeDate": self.snapshot_date, "openInterest": 100, "volume": 10}
            for strike in (97, 99, 100, 101, 103)
        ])

        puts = _side_observations(frame, 100, self.snapshot_date, "puts")
        calls = _side_observations(frame, 100, self.snapshot_date, "calls")

        self.assertEqual([m for m, _ in puts], [0.97, 0.99, 1.0, 1.01])
        self.assertEqual([m for m, _ in calls], [0.99, 1.0, 1.01, 1.03])

    def test_interpolation_stops_at_wide_gaps_and_does_not_extrapolate(self):
        grid = [0.96, 0.98, 1.00, 1.02, 1.04]
        result = _interpolate(grid, [(0.98, 20.0), (1.00, 22.0), (1.02, 24.0)])

        self.assertEqual(result, [None, 20.0, 22.0, 24.0, None])
        gap_result = _interpolate(
            [1.00], [(0.96, 20.0), (1.04, 24.0)]
        )
        self.assertEqual(gap_result, [None])

    def test_outlier_smoothing_and_linear_interpolation_do_not_overshoot(self):
        cleaned = _despike_observations([(0.94, 22.0), (0.95, 55.0), (0.96, 24.0)])
        self.assertEqual(cleaned, [(0.94, 22.0), (0.95, 24.0), (0.96, 24.0)])
        self.assertEqual(_interpolate([0.95, 0.96, 0.97], [(0.95, 20.0), (0.97, 30.0)]),
                         [20.0, 25.0, 30.0])

    def test_surface_export_uses_otm_puts_calls_and_blends_atm(self):
        expirations = [
            (self.snapshot_date + timedelta(days=dte)).isoformat()
            for dte in (8, 31, 62, 92, 181)
        ]
        call_quotes = pd.DataFrame([
            {"strike": strike, "bid": 1.0, "ask": 1.1, "impliedVolatility": iv,
             "lastTradeDate": self.snapshot_date, "openInterest": 100, "volume": 10}
            for strike, iv in ((97, 0.06), (99, 0.20), (100, 0.22), (101, 0.24), (103, 0.26))
        ])
        put_quotes = pd.DataFrame([
            {"strike": strike, "bid": 1.0, "ask": 1.1, "impliedVolatility": iv,
             "lastTradeDate": self.snapshot_date, "openInterest": 100, "volume": 10}
            for strike, iv in ((97, 0.30), (99, 0.28), (100, 0.26), (101, 0.24), (103, 0.89))
        ])
        chains = {
            expiry: {"calls": call_quotes, "puts": put_quotes}
            for expiry in expirations
        }

        snapshot = build_surface_snapshot(
            "SPY", 100, self.snapshot_date, "2026-01-02T21:00:00Z",
            expirations, chains,
        )

        atm_index = snapshot["moneynessGrid"].index(1.0)
        self.assertTrue(snapshot["available"])
        self.assertEqual(snapshot["moneynessGrid"][0], 0.85)
        self.assertEqual(snapshot["moneynessGrid"][-1], 1.15)
        self.assertEqual(len(snapshot["moneynessGrid"]), 31)
        self.assertAlmostEqual(snapshot["smiles"][0]["smileIvPct"][12], 30.0)
        self.assertAlmostEqual(snapshot["smiles"][0]["smileIvPct"][14], 24.0)
        self.assertAlmostEqual(snapshot["ivPct"][0][atm_index], 24.0)
        self.assertAlmostEqual(snapshot["smiles"][0]["smileIvPct"][18], 26.0)
        self.assertNotIn("callIvPct", snapshot["smiles"][0])
        self.assertNotIn("putIvPct", snapshot["smiles"][0])

    def test_missing_chains_produce_explicit_unavailable_grid(self):
        snapshot = build_surface_snapshot(
            "SPY", 500.0, self.snapshot_date, "2026-01-02T21:00:00Z",
            [], {},
        )

        self.assertFalse(snapshot["available"])
        self.assertEqual(len(snapshot["tenors"]), 5)
        self.assertTrue(all(value is None for row in snapshot["ivPct"] for value in row))
        self.assertTrue(all(value is None for smile in snapshot["smiles"] for value in smile["smileIvPct"]))

    def test_source_failure_returns_unavailable_snapshot(self):
        with patch("yfinance.Ticker", side_effect=RuntimeError("offline")):
            snapshot = fetch_surface()

        self.assertFalse(snapshot["available"])
        self.assertIn("temporarily unavailable", snapshot["message"])


if __name__ == "__main__":
    unittest.main()
