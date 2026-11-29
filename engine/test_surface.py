import unittest
from datetime import date, timedelta
from unittest.mock import patch

import pandas as pd

from engine.fetch_surface import (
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
            {"strike": 102, "bid": 1.0, "ask": 3.0, "impliedVolatility": 0.22,
             "lastTradeDate": self.snapshot_date, "openInterest": 100, "volume": 10},
            {"strike": 104, "bid": 1.0, "ask": 1.1, "impliedVolatility": 4.0,
             "lastTradeDate": self.snapshot_date, "openInterest": 100, "volume": 10},
            {"strike": 106, "bid": 1.0, "ask": 1.1, "impliedVolatility": 0.24,
             "lastTradeDate": self.snapshot_date - timedelta(days=10), "openInterest": 100, "volume": 10},
            {"strike": 108, "bid": 1.0, "ask": 1.1, "impliedVolatility": 0.24,
             "lastTradeDate": self.snapshot_date, "openInterest": 2, "volume": 0},
        ])

        observations = _side_observations(frame, 100, self.snapshot_date)

        self.assertEqual(observations, [(0.98, 20.0)])

    def test_interpolation_stops_at_wide_gaps_and_does_not_extrapolate(self):
        grid = [0.96, 0.98, 1.00, 1.02, 1.04]
        result = _interpolate(grid, [(0.98, 20.0), (1.00, 22.0), (1.02, 24.0)])

        self.assertEqual(result, [None, 20.0, 22.0, 24.0, None])
        gap_result = _interpolate(
            [1.00], [(0.96, 20.0), (1.04, 24.0)]
        )
        self.assertEqual(gap_result, [None])

    def test_surface_export_combines_available_call_and_put_quotes(self):
        expirations = [
            (self.snapshot_date + timedelta(days=dte)).isoformat()
            for dte in (8, 31, 62, 92, 181)
        ]
        call_quotes = pd.DataFrame([
            {"strike": strike, "bid": 1.0, "ask": 1.1, "impliedVolatility": iv,
             "lastTradeDate": self.snapshot_date, "openInterest": 100, "volume": 10}
            for strike, iv in ((98, 0.20), (100, 0.22), (102, 0.24))
        ])
        put_quotes = pd.DataFrame([
            {"strike": strike, "bid": 1.0, "ask": 1.1, "impliedVolatility": iv,
             "lastTradeDate": self.snapshot_date, "openInterest": 100, "volume": 10}
            for strike, iv in ((98, 0.24), (100, 0.26), (102, 0.28))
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
        self.assertAlmostEqual(snapshot["ivPct"][0][atm_index], 24.0)
        self.assertAlmostEqual(snapshot["smiles"][0]["callIvPct"][atm_index], 22.0)
        self.assertAlmostEqual(snapshot["smiles"][0]["putIvPct"][atm_index], 26.0)

    def test_missing_chains_produce_explicit_unavailable_grid(self):
        snapshot = build_surface_snapshot(
            "SPY", 500.0, self.snapshot_date, "2026-01-02T21:00:00Z",
            [], {},
        )

        self.assertFalse(snapshot["available"])
        self.assertEqual(len(snapshot["tenors"]), 5)
        self.assertTrue(all(value is None for row in snapshot["ivPct"] for value in row))

    def test_source_failure_returns_unavailable_snapshot(self):
        with patch("yfinance.Ticker", side_effect=RuntimeError("offline")):
            snapshot = fetch_surface()

        self.assertFalse(snapshot["available"])
        self.assertIn("temporarily unavailable", snapshot["message"])


if __name__ == "__main__":
    unittest.main()
