#!/usr/bin/env python3
"""Local read-only join of canonical BAĞYT requirements and delivery mechanisms."""
import argparse
import csv
import json
import re
from collections import deque
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DOCS = ROOT / "docs"
ANNOTATIONS = (
    "id", "mechanisms", "resources", "related_prerequisites", "acceptance_focus", "check_now",
)
FIELD_NAMES = {
    "mechanisms": {"requires", "anchor", "present", "gap"},
    "resources": {"reason", "resource", "scenario"},
}
VALID_STATUS = {"PASS", "PARTIAL", "FAIL", "BLOCKED", "PLANNED", "NOT RUN", "N/A"}
ID_RE = re.compile(r"[A-Z]+-(?:\d+(?:\.[a-z])?|[A-Z]+)\Z")


def assert_valid(condition, message):
    if not condition:
        raise ValueError(message)


def load_table(path, *, delimiter=",", expected=None):
    with path.open(encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle, delimiter=delimiter)
        assert_valid(not expected or tuple(reader.fieldnames or ()) == expected,
                     f"{path.name}: unexpected column headings")
        result = {}
        for line, row in enumerate(reader, 2):
            key = row.get("id")
            assert_valid(None not in row and all(v is not None for v in row.values()),
                         f"{path.name}:{line}: row does not match headings")
            assert_valid(bool(key and ID_RE.fullmatch(key)) and key not in result,
                         f"{path.name}:{line}: invalid or repeated ID {key!r}")
            result[key] = row
        return result


def unique(values, label):
    assert_valid(len(values) == len(set(values)), f"Duplicate links in {label}")
    return values


def matrix_dependencies(value):
    # This literal exists in the source matrix. It is not a named ID or a hard
    # prerequisite on every product row: the QA annotation names applicable links.
    names = [part.strip() for part in value.split("/") if part.strip()]
    return [item for item in names if item != "применимые требования"]


def validate(matrix, annotations, data):
    assert_valid(set(matrix) == set(annotations), "Coverage mismatch: missing "
                 f"{', '.join(sorted(set(matrix)-set(annotations))) or '—'}; extra "
                 f"{', '.join(sorted(set(annotations)-set(matrix))) or '—'}")
    assert_valid(set(data) == set(FIELD_NAMES), "Unexpected JSON top-level keys")
    graph = {}
    refs = {}
    for kind, names in data.items():
        assert_valid(isinstance(names, dict), f"Expected object for {kind}")
        prefix = "M/" if kind == "mechanisms" else "R/"
        for key, fields in names.items():
            assert_valid(re.fullmatch(r"[a-z][a-z0-9-]*", key), f"Invalid {kind} key: {key}")
            assert_valid(isinstance(fields, dict) and set(fields) == FIELD_NAMES[kind],
                         f"Unexpected fields for {prefix}{key}")
            for name, field in fields.items():
                if name == "requires":
                    assert_valid(isinstance(field, list) and all(isinstance(v, str) for v in field),
                                 f"{prefix}{key}: requires must be a list of IDs")
                else:
                    assert_valid(isinstance(field, str) and field.strip(),
                                 f"{prefix}{key}: empty {name}")
            if kind == "mechanisms":
                p = Path(fields["anchor"])
                assert_valid(not p.is_absolute() and ".." not in p.parts and
                             (ROOT / p).is_file(), f"{prefix}{key}: missing local anchor {p}")
            graph[prefix+key] = ["M/"+x for x in unique(fields.get("requires", []), key)]
    master_lines = (DOCS / "MASTER_TZ.md").read_text(encoding="utf-8").splitlines()
    for key, matrix_row in matrix.items():
        annotation = annotations[key]
        assert_valid(matrix_row["status"] in VALID_STATUS, f"{key}: invalid canonical status")
        assert_valid(all(matrix_row[label].strip() for label in
                         ("source", "requirement", "implementation", "test_method", "next_action")),
                     f"{key}: missing canonical source, implementation, verification or next action")
        anchor = re.fullmatch(r"docs/MASTER_TZ\.md:(\d+)", matrix_row["source"])
        assert_valid(bool(anchor) and 0 < int(anchor[1]) <= len(master_lines),
                     f"{key}: invalid master clause pointer")
        base_id = key.rsplit(".", 1)[0]
        assert_valid(base_id in master_lines[int(anchor[1])-1],
                     f"{key}: master clause does not point to corresponding ID")
        for column in ("mechanisms", "acceptance_focus", "check_now"):
            assert_valid(annotation[column].strip(), f"{key}: missing {column}")
        declared = unique(matrix_dependencies(matrix_row["dependency"]), key+" matrix dependencies")
        additionally = unique(annotation["related_prerequisites"].split(), key+" local prerequisites")
        mechanisms = unique(annotation["mechanisms"].split(), key+" mechanisms")
        resources = unique(annotation["resources"].split(), key+" resources")
        assert_valid(matrix_row["status"] != "BLOCKED" or
                     (resources and matrix_row["blocker"].strip()),
                     f"{key}: BLOCKED needs canonical cause and concrete external resource")
        refs[key] = (declared, additionally, mechanisms, resources)
        graph[key] = list(dict.fromkeys(declared + additionally)) + [
            *("M/"+m for m in mechanisms), *("R/"+r for r in resources),
        ]
    for node, parents in graph.items():
        for parent in parents:
            assert_valid(parent in graph, f"{node}: unknown dependency {parent}")
    used = {dep for parents in graph.values() for dep in parents}
    for node in graph:
        if "/" in node:
            assert_valid(node in used, f"Orphaned dependency {node}")
    validate_acyclic(graph)
    return graph, refs


def validate_acyclic(graph):
    checked, active = set(), []

    def visit(node):
        if node in active:
            raise ValueError("Dependency cycle: " + " → ".join(active[active.index(node):]+[node]))
        if node in checked:
            return
        active.append(node)
        for parent in graph[node]:
            visit(parent)
        active.pop()
        checked.add(node)

    for node in graph:
        visit(node)


def action_graph(graph, refs, include_matrix=False):
    if include_matrix:
        return graph
    return {node: (list(refs[node][1]) + [dep for dep in deps if "/" in dep]
                  if node in refs else deps) for node, deps in graph.items()}


def impact(graph, origin):
    """One shortest reverse chain per impacted node; includes nested mechanisms."""
    index = {node: [] for node in graph}
    for node, deps in graph.items():
        for dep in deps:
            index[dep].append(node)
    paths, queue = {origin: (origin,)}, deque([origin])
    while queue:
        current = queue.popleft()
        # A permission has precisely the scope of its explicitly attached rows.
        # In particular, a participant gate must not follow a technical UI edge.
        if origin.startswith("R/") and current != origin:
            continue
        for child in index[current]:
            if child not in paths:
                paths[child] = paths[current] + (child,)
                queue.append(child)
    return {key: path for key, path in paths.items() if key != origin}


def master_clause(source):
    # The matrix may contain a concise first sentence. The original section
    # contains the rest of the criterion and must be read before acceptance.
    lines = (DOCS / "MASTER_TZ.md").read_text(encoding="utf-8").splitlines()
    start = int(source.rsplit(":", 1)[1]) - 1
    next_clause = re.compile(r"^\s*(?:[-*]\s+)?\*\*[A-Z]+-[A-Z0-9]+[. :*]")
    end = next((i for i in range(start+1, len(lines))
                if next_clause.search(lines[i]) or re.match(r"^\s*\|\s*[A-Z]+-[A-Z0-9]+\s*\|", lines[i])
                or lines[i].lstrip().startswith(("##", "**Приёмка"))), len(lines))
    return "\n".join(lines[start:end]).strip()


def show(key, matrix, rows, data, graph, refs):
    if key.startswith("M/"):
        m = data["mechanisms"][key[2:]]
        print(f"{key}\n  Известно: {m['present']}\n  Не закрыто: {m['gap']}"
              f"\n  Опора: {m['anchor']}\n  Зависит от: {', '.join(graph[key]) or '—'}")
        return
    if key.startswith("R/"):
        r = data["resources"][key[2:]]
        print(f"{key}\n  Причина: {r['reason']}\n  Ресурс: {r['resource']}\n  После доступа: {r['scenario']}")
        return
    row = matrix[key]
    annotation = rows[key]
    declared, additional, mechanisms, resources = refs[key]
    print(f"{key} [{row['status']}] · {row['priority']} · {row['milestone']}")
    print(f"Мастер-ТЗ: {row['source']}\n{master_clause(row['source'])}")
    print(f"Краткая формулировка матрицы: {row['requirement']}")
    print(f"Реализовано по матрице: {row['implementation']}")
    print(f"Остаток / следующий шаг по матрице: {row['next_action']}")
    if row["defect"]:
        print("Дефект по матрице: " + row["defect"])
    if row["blocker"]:
        print("Блокер по матрице: " + row["blocker"])
    print("Исходные зависимости: " + (row["dependency"] or "—"))
    print("Предлагаемый порядок проверки: " + (", ".join(additional) or "—"))
    print("Полная приёмка: весь канонический критерий и применимые условия QA-04.")
    print("Фокус проверки полноты: " + annotation["acceptance_focus"])
    print("Доступная проверка (план, не результат): " + annotation["check_now"])
    print("Текущий вход / метод / среда по матрице: " + " · ".join(
        row[name] for name in ("ui_entry", "test_method", "test_environment")))
    for token in row["evidence"].split(";"):
        locator = token.strip()
        if locator:
            p = ROOT / locator
            visibility = "доступен локально" if p.exists() else "не найден в этом checkout"
            print(f"Артефакт из матрицы: {locator} ({visibility}; содержание не проверено командой)")
    for m in mechanisms:
        show("M/"+m, matrix, rows, data, graph, refs)
    for r in resources:
        show("R/"+r, matrix, rows, data, graph, refs)
    if not resources:
        print("Отдельный внешний ресурс не указан; это не подтверждение отсутствия внешних условий.")


def expect_failure(run, message):
    try:
        run()
    except ValueError as exc:
        assert_valid(message in str(exc), f"Expected {message!r}, got {exc}")
    else:
        raise ValueError(f"Negative scenario did not fail: {message}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("check", help="Verify coverage and every edge, blocker and dependency chain")
    sub.add_parser("self-test", help="Check unknown edges, missing rows, cycles and live status join")
    for cmd in ("show", "impact"):
        target = sub.add_parser(cmd, help="Show row/resource or reverse verification chains")
        target.add_argument("key", help="Requirement ID, M/<mechanism> or R/<resource>")
        if cmd == "impact":
            target.add_argument("--include-matrix", action="store_true",
                                help="Include broad canonical prerequisite edges")
    args = parser.parse_args()
    data = json.loads((DOCS / "requirement-dependencies.json").read_text(encoding="utf-8"))
    matrix = load_table(DOCS / "requirements_matrix.csv")
    rows = load_table(DOCS / "requirement-dependencies.tsv", delimiter="|", expected=ANNOTATIONS)
    graph, refs = validate(matrix, rows, data)
    if args.command in ("show", "impact"):
        assert_valid(args.key in graph, f"Unknown graph node {args.key!r}")
        if args.command == "show":
            show(args.key, matrix, rows, data, graph, refs)
        else:
            paths = impact(action_graph(graph, refs, args.include_matrix), args.key)
            for key, path in paths.items():
                if key in matrix:
                    print(f"[{matrix[key]['status']}] " + " → ".join(path)
                          + " · " + rows[key]["check_now"])
            print(f"Зависимых требований: {len(paths.keys() & matrix.keys())}")
    else:
        if args.command == "self-test":
            missing = {key: row for key, row in rows.items() if key != "ARCH-03"}
            expect_failure(lambda: validate(matrix, missing, data), "Coverage mismatch")
            wrong = rows | {"ARCH-03": rows["ARCH-03"] | {"mechanisms": "nonexistent"}}
            expect_failure(lambda: validate(matrix, wrong, data), "unknown dependency")
            cyclic = rows | {"ARCH-03": rows["ARCH-03"] | {"related_prerequisites": "ARCH-04"}}
            expect_failure(lambda: validate(matrix, cyclic, data), "Dependency cycle")
            missing_resource = rows | {"QA-N": rows["QA-N"] | {"resources": ""}}
            expect_failure(lambda: validate(matrix, missing_resource, data), "BLOCKED needs")
            assert_valid("QA-D" in impact(action_graph(graph, refs), "M/scene-editor"), "Missing cross-module regression")
            assert_valid({"MIS-04", "RES-03", "QA-N"} <= impact(graph, "R/participants").keys(),
                         "Missing research permission mapping")
            assert_valid("QA-A" not in impact(graph, "R/participants"),
                         "A research permission must not block technical Web QA")
            modified = matrix | {"ARCH-03": matrix["ARCH-03"] | {"status": "PLANNED"}}
            fresh_graph, _ = validate(modified, rows, data)
            assert_valid(fresh_graph == graph and modified["ARCH-03"]["status"] !=
                         matrix["ARCH-03"]["status"], "Status is not independent of graph")
            print("Self-test: missing row, unknown node, cycle, unresolved blocker and reverse paths OK")
        print(f"OK: {len(matrix)} requirements, {len(data['mechanisms'])} mechanisms, "
              f"{len(data['resources'])} external resources, {sum(map(len, graph.values()))} edges")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, KeyError) as exc:
        raise SystemExit(f"ERROR: {exc}") from exc
