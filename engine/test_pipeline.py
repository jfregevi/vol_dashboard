import unittest

import numpy as np
import pandas as pd

from engine.pipeline import build_dataset


class SpotVolCorrelationTests(unittest.TestCase):
    def test_rolling_correlations_use_spx_returns_and_vix_percentage_changes(self):
        dates = pd.date_range("2020-01-01", periods=100, freq="B")
        vix_log_returns = 0.001 * np.sin(np.arange(len(dates)))
        raw = pd.DataFrame(index=dates)
        raw["VIX"] = 20 * np.exp(np.cumsum(vix_log_returns))
        raw["SPX"] = 4000 * np.exp(np.cumsum(-vix_log_returns))
        for column in ("VIX9D", "VIX3M", "VIX6M", "SKEW", "VVIX"):
            raw[column] = 20.0
        raw.loc[dates[80], "SPX"] = np.nan

        dataset = build_dataset(raw)

        self.assertTrue(pd.isna(dataset["spot_vol_corr_20d"].iloc[19]))
        self.assertLess(dataset["spot_vol_corr_20d"].iloc[20], -0.99)
        self.assertTrue(pd.isna(dataset["spot_vol_corr_60d"].iloc[59]))
        self.assertLess(dataset["spot_vol_corr_60d"].iloc[60], -0.99)


if __name__ == "__main__":
    unittest.main()
