"""
watch.py - keep the data fresh while you work: re-runs the export every VOL_REFRESH_MINUTES (default 1440).

    python engine/watch.py                       # daily
    set VOL_REFRESH_MINUTES=60 && python engine/watch.py        (Windows cmd: hourly)

Leave it running in a second terminal next to `npm run dev`: the open page reloads the data by itself.
A failed refresh is printed and retried at the next interval; the previous files stay in place.
"""
import time
import traceback

import export_json
import pipeline as P

if __name__ == "__main__":
    while True:
        try:
            export_json.run()
        except Exception:
            traceback.print_exc()
        print(f"next refresh in {P.REFRESH_MINUTES} min")
        time.sleep(P.REFRESH_MINUTES * 60)
