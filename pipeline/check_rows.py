"""Manifest `checks` row lists for the methods page tables: shape contract.

Optional keys (absent in a manifest written before they existed; the next monthly refresh adds them), validated when
present: `checks.world_rows`, `checks.wdi_warning_rows`, `checks.regression.revision_rows`. Each is the structured twin
of a string list that stays for logs: `world`, `wdi_warnings`, `regression.revisions` (same entries, same order).
`validate` returns problem lines (empty = valid); run.py refuses to write a manifest with any.
"""
from __future__ import annotations

from pipeline.regress import ROW_KEYS as REVISION_KEYS

WORLD_KEYS = ("series_id", "year", "entity_sum", "wipo_total", "kind", "known_quirk")
WORLD_KINDS = ("exceeds_total", "below_min_ratio")
WDI_KEYS = ("office", "year", "type_key", "wipo", "world_bank")
REVISION_SCOPES = ("entity", "overview")
# column types: "int" = whole number (not bool), "num" = int or float, "str", "bool"; a "?" suffix allows null
WORLD_TYPES = {"series_id": "str", "year": "int", "entity_sum": "int", "wipo_total": "int", "kind": "str",
               "known_quirk": "bool"}
WDI_TYPES = {"office": "str", "year": "int", "type_key": "str", "wipo": "int", "world_bank": "int"}
REVISION_TYPES = {"scope": "str", "code": "str", "series_id": "str?", "type_key": "str?", "measure": "str?",
                  "year": "int", "old": "num", "new": "num?", "change_pct": "num?", "withdrawn": "bool"}


def _fits(value: object, kind: str) -> bool:
    if kind.endswith("?") and value is None:
        return True
    kind = kind.rstrip("?")
    if kind == "bool":
        return isinstance(value, bool)
    if isinstance(value, bool):
        return False
    return {"str": isinstance(value, str), "int": isinstance(value, int),
            "num": isinstance(value, (int, float))}[kind]


def _validate_rows(where: str, rows: object, keys: tuple[str, ...], types: dict[str, str]) -> list[str]:
    if not isinstance(rows, list):
        return [f"{where}: not a list"]
    problems = []
    for index, row in enumerate(rows):
        if not isinstance(row, dict) or set(row) != set(keys):
            problems.append(f"{where}[{index}]: keys must be exactly {sorted(keys)}")
            continue
        problems += [f"{where}[{index}].{key}: expected {types[key]}, got {row[key]!r}"
                     for key in keys if not _fits(row[key], types[key])]
    return problems


def validate(checks: dict) -> list[str]:
    """Problem lines for the row lists present in a manifest `checks` block (absent lists are fine)."""
    problems = []
    if "world_rows" in checks:
        problems += _validate_rows("checks.world_rows", checks["world_rows"], WORLD_KEYS, WORLD_TYPES)
        problems += [f"checks.world_rows[{index}].kind: {row['kind']!r}" for index, row in enumerate(checks["world_rows"])
                     if isinstance(row, dict) and row.get("kind") not in WORLD_KINDS]
    if "wdi_warning_rows" in checks:
        problems += _validate_rows("checks.wdi_warning_rows", checks["wdi_warning_rows"], WDI_KEYS, WDI_TYPES)
    regression = checks.get("regression")
    if isinstance(regression, dict) and "revision_rows" in regression:
        rows = regression["revision_rows"]
        problems += _validate_rows("checks.regression.revision_rows", rows, REVISION_KEYS, REVISION_TYPES)
        problems += [f"checks.regression.revision_rows[{index}].scope: {row['scope']!r}"
                     for index, row in enumerate(rows) if isinstance(row, dict) and row.get("scope") not in REVISION_SCOPES]
        if isinstance(regression.get("revisions"), list) and isinstance(rows, list) \
                and len(rows) != len(regression["revisions"]):
            problems.append("checks.regression.revision_rows: not as long as revisions")
    if "world_rows" in checks and isinstance(checks.get("world"), list) and isinstance(checks["world_rows"], list) \
            and len(checks["world_rows"]) != len(checks["world"]):
        problems.append("checks.world_rows: not as long as world")
    if "wdi_warning_rows" in checks and isinstance(checks.get("wdi_warnings"), list) \
            and isinstance(checks["wdi_warning_rows"], list) \
            and len(checks["wdi_warning_rows"]) != len(checks["wdi_warnings"]):
        problems.append("checks.wdi_warning_rows: not as long as wdi_warnings")
    return problems
