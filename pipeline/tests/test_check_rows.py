"""Manifest check row lists (pipeline/check_rows.py): optional, validated when present; hand-made fixture."""
import copy
import json
from pathlib import Path

from pipeline import check_rows

FIXTURE = Path(__file__).parent / "fixtures" / "check_rows_small.json"
MAX_FIXTURE_BYTES = 8 * 1024


def checks():
    return json.loads(FIXTURE.read_text(encoding="utf-8"))["checks"]


def test_fixture_is_hand_made_small_and_valid():
    assert json.loads(FIXTURE.read_text(encoding="utf-8"))["_fixture"] == "hand-made"
    assert FIXTURE.stat().st_size <= MAX_FIXTURE_BYTES
    assert check_rows.validate(checks()) == []


def test_absent_rows_are_valid():
    assert check_rows.validate({"wdi": "pass", "world": ["x"], "wdi_warnings": [], "regression": {"revisions": []}}) == []
    assert check_rows.validate({}) == []


def test_bad_rows_named():
    broken = checks()
    del broken["world_rows"][0]["year"]
    broken["wdi_warning_rows"][0]["wipo"] = "1"
    broken["regression"]["revision_rows"][0]["withdrawn"] = 1
    broken["regression"]["revision_rows"][1]["scope"] = "group"
    problems = check_rows.validate(broken)
    assert any("world_rows[0]: keys" in line for line in problems)
    assert any("wdi_warning_rows[0].wipo" in line for line in problems)
    assert any("revision_rows[0].withdrawn" in line for line in problems)
    assert any("revision_rows[1].scope" in line for line in problems)


def test_row_lists_must_match_their_string_lists():
    broken = copy.deepcopy(checks())
    broken["world_rows"].pop()
    broken["wdi_warning_rows"].pop()
    broken["regression"]["revision_rows"].pop()
    problems = check_rows.validate(broken)
    assert len(problems) == 3 and all("not as long as" in line for line in problems)


def test_malformed_row_lists_and_missing_enum_keys_report_problems():
    problems = check_rows.validate({"world_rows": None, "regression": {"revision_rows": None}})
    assert problems == ["checks.world_rows: not a list", "checks.regression.revision_rows: not a list"]

    broken = checks()
    del broken["world_rows"][0]["kind"]
    del broken["regression"]["revision_rows"][0]["scope"]
    problems = check_rows.validate(broken)
    assert any("world_rows[0]: keys" in line for line in problems)
    assert any("revision_rows[0]: keys" in line for line in problems)
