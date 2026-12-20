"""Extract Chromium Viz feedback, not monitor scan-out, from one controlled tab."""
import collections
import json
import math
import sys
from pathlib import Path

trace = json.loads(Path(sys.argv[1]).read_text())["traceEvents"]
lo, hi = [next(e for e in trace if e["name"] == "bagyt-measure-" + mark) for mark in ("start", "end")]
assert lo["pid"] == hi["pid"] and hi["ts"] > lo["ts"]
def key(e):
    return e["pid"], e["tid"], json.dumps(e.get("id2", e.get("id")), sort_keys=True)
begin = {}
states = collections.Counter()
by_display = {}
for e in sorted(trace, key=lambda e:e.get("ts", 0)):
    if e["name"] != "PipelineReporter" or e["pid"] != lo["pid"]:
        continue
    if e["ph"] == "b":
        begin[key(e)] = e
    elif e["ph"] == "e":
        first = begin.pop(key(e), None)
        if first and lo["ts"] <= e["ts"] <= hi["ts"]:
            report = first["args"]["frame_reporter"]
            state = report["state"]
            states[state] += 1
            display = report.get("display_trace_id")
            if state in {"STATE_PRESENTED_ALL", "STATE_PRESENTED_PARTIAL"} and display:
                by_display[display] = e["ts"]
stamps = sorted(by_display.values())
gaps = sorted((b-a)/1000 for a,b in zip(stamps, stamps[1:]))
report = {
    "source": "Chromium PipelineReporter presented states, distinct nonzero display_trace_id",
    "scope": "isolated renderer PID; headless feedback, not scanout",
    "windowMs": (hi["ts"]-lo["ts"])/1000, "states": states,
    "uniquePresented": len(stamps), "feedbackHz": len(stamps)*1e6/(hi["ts"]-lo["ts"]) if stamps else None,
    "feedbackIntervalP95Ms": gaps[math.ceil(len(gaps)*.95)-1] if gaps else None,
}
print(json.dumps(report, indent=2))
