#!/usr/bin/env python3
"""Export the checked A8 partial ledger using the existing requirements graph."""
import argparse
import csv
import json
import sys
from collections import Counter
from pathlib import Path
from runpy import run_path

graph = run_path(str(Path(__file__).with_name("requirements-graph.py")))
root, docs = graph["ROOT"], graph["DOCS"]
load, extract = graph["load_table"], graph["master_clause"]
baseline_dir = docs / "acceptance"
states = {
    "V": "VERIFIED_BASELINE", "H": "HISTORICAL_NOT_REPLAYED",
    "U": "IMPLEMENTED_NOT_ACCEPTED", "M": "MISSING",
    "F": "DEFECT_CONFIRMED", "E": "EXTERNAL", "G": "DEPENDENT_GATE",
}
verified = {"VERIFIED_A9", "VERIFIED_A10"}
updates = verified | {"IMPLEMENTED_NOT_ACCEPTED", "DEFECT_CONFIRMED"}

def records(p):
    for n, line in enumerate(p.read_text(encoding="utf-8").splitlines(), 1):
        if line and not line.startswith("#"):
            yield n, [p.strip() for p in line.split("|")]

def write(p, rows):
    with p.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)

def main():
    arg = argparse.ArgumentParser(description=__doc__)
    arg.add_argument("--matrix", type=Path, default=docs / "requirements_matrix.csv", help="Frozen A8 matrix (the 121-row authoritative baseline)")
    arg.add_argument("--out", type=Path, required=True)
    arg.add_argument("--checkpoint", choices=("a9", "a10"), default="a9", help="Cumulative evidence overlay; preserve A9 as the default historical export.")
    a = arg.parse_args()
    baseline = load(a.matrix)
    annotated = load(docs / "requirement-dependencies.tsv", delimiter="|", expected=graph["ANNOTATIONS"])
    deps, _ = graph["validate"](baseline, annotated, json.loads((docs / "requirement-dependencies.json").read_text()))
    partial = {k for k, t in baseline.items() if t["status"] == "PARTIAL"}
    assert len(baseline) == 121 and len(partial) == 92, "Use the original accepted A8 matrix, not the updated status."
    parents, atoms = {}, {}
    for n, fields in records(baseline_dir / "a8-partial-assessments.tsv"):
        assert len(fields) == 7 and all(fields), n
        key, category, clauses, defect, external, gate, extra = fields
        assert key in partial and key not in parents and category in "ABCDE" and len(category) == 1, n
        row = baseline[key]
        evidence = row["evidence"] + "; " + extra
        groups = {k: [] for k in states}
        for i, token in enumerate(clauses.split(";"), 1):
            status, check = map(str.strip, token.split(":", 1))
            assert status in states and check, (key, token)
            atom = f"{key}.{i:02}"
            groups[status].append(atom + " " + check)
            atoms[atom] = {
                "id": atom, "parent": key, "criterion": check,
                "state_before": states[status], "state_now": states[status],
                "evidence_before": evidence if status in {"V", "H", "F"} else "",
                "evidence_now": "", "next": gate,
            }
        parents[key] = {
            "id": key, "baseline_status": row["status"], "category": category,
            "source": row["source"], "full_source_criterion": extract(row["source"]),
            "matrix_scope": row["requirement"] if "." in key else "",
            "verified_before": "\n".join(groups["V"]), "older_only": "\n".join(groups["H"]),
            "implemented_not_accepted": "\n".join(groups["U"]), "missing": "\n".join(groups["M"]),
            "defects": defect, "confirmed_failed_atoms": "\n".join(groups["F"]),
            "dependencies": " ".join(deps[key]), "external": external,
            "external_and_dependent_atoms": "\n".join(groups["E"] + groups["G"]),
            "close_to_pass": gate, "source_evidence": evidence,
        }
    assert set(parents) == partial
    checkpoints = ("a9", "a10") if a.checkpoint == "a10" else ("a9",)
    for checkpoint in checkpoints:
        delta = baseline_dir / f"{checkpoint}-clause-deltas.tsv"
        seen = set()
        if delta.exists():
            for n, fields in records(delta):
                assert len(fields) == 3 and all(fields), n
                atom, status, evidence = fields
                assert atom in atoms and atom not in seen and status in updates, (atom, status)
                seen.add(atom)
                atoms[atom].update(state_now=status, evidence_now=evidence)
    a.out.mkdir(parents=True, exist_ok=True)
    write(a.out / "requirements-partial-a8.csv", list(parents.values()))
    write(a.out / "acceptance-atoms.csv", list(atoms.values()))
    groups = {k: [i for i, p in parents.items() if p["category"] == k] for k in "ABCDE"}
    before, after = (Counter(a[k] for a in atoms.values()) for k in ("state_before", "state_now"))
    result = {"parents": len(parents), "atoms": len(atoms), "categories": groups,
        "baseline": dict(sorted(before.items())), "current": dict(sorted(after.items())),
        "baseline_verified": before["VERIFIED_BASELINE"],
        "newly_verified": sum(x["state_before"] != "VERIFIED_BASELINE" and x["state_now"] in verified for x in atoms.values()),
        "baseline_items_reverified": sum(x["state_before"] == "VERIFIED_BASELINE" and x["state_now"] in verified for x in atoms.values())}
    (a.out / "summary.json").write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({**result, "categories": {k: len(v) for k, v in groups.items()}}, ensure_ascii=False))

if __name__ == "__main__":
    sys.dont_write_bytecode = True
    main()
