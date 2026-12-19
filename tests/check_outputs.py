"""Reconstruct sample counts independently; run after tests/browser.cjs."""

from __future__ import annotations
from collections import Counter
import csv
import json
from pathlib import Path
import sys
from xml.etree import ElementTree as ET


def cpu(path: Path) -> Counter:
    data = json.loads(path.read_text(encoding="utf-8"))
    nodes = {n["id"]: n for n in data["nodes"]}
    frames = {}
    for i, node in nodes.items():
        frame = node["callFrame"]
        name = frame["functionName"].strip() or "(anonymous)"
        base = frame["url"].split("?")[0].split("#")[0].replace("\\", "/").split("/")[-1]
        if base:
            name += " · " + base
            if frame["lineNumber"] >= 0:
                name += ":" + str(frame["lineNumber"] + 1)
                if frame["columnNumber"] >= 0:
                    name += ":" + str(frame["columnNumber"] + 1)
        frames[i] = name.replace("%", "%25").replace(";", "%3B")
    parents = {child: n["id"] for n in nodes.values() for child in n.get("children", [])}
    result = Counter()
    for i in data["samples"]:
        parts = [frames[i]]
        while i in parents:
            i = parents[i]
            parts.insert(0, frames[i])
        result[";".join(parts)] += 1
    return result


def folded(path: Path) -> Counter:
    result = Counter()
    for line in path.read_text(encoding="utf-8").splitlines():
        name, count = line.rsplit(" ", 1)
        result[name] += int(count)
    return result


def verify(csv_file: Path, runs: list[Counter]):
    with csv_file.open(encoding="utf-8-sig", newline="") as f:
        rows = list(csv.DictReader(f))
    totals = [sum(r.values()) for r in runs]
    expected = []
    for run in runs:
        inclusive = Counter()
        for key, value in run.items():
            path = key.split(";")
            for i in range(1, len(path) + 1):
                inclusive[";".join(path[:i])] += value
        expected.append(inclusive)
    keys = set(expected[0]) | set(expected[1])
    assert len(rows) == len(keys)
    for row in rows:
        path = row["path"]
        if path not in keys and path.startswith("'"):
            path = path[1:]
        keys.remove(path)
        assert int(row["depth"]) == len(path.split(";"))
        for column, counters, prefix, change in [
            ("inclusive_", expected, "share_", "change_pp"),
            ("self_", runs, "self_", "self_change_pp"),
        ]:
            percentages = []
            for i, key in enumerate("AB"):
                count = counters[i][path]
                assert int(row[column + key]) == count
                share = count * 100 / totals[i]
                assert abs(float(row[prefix + key + "_pct"]) - share) < 1e-8
                percentages.append(share)
            assert abs(float(row[change]) - percentages[1] + percentages[0]) < 1e-8
    assert not keys
    print(f"{csv_file.name}: {len(rows)} paths; samples {totals[0]} + {totals[1]}; all counts and deltas agree.")


if __name__ == "__main__":
    folder = Path(sys.argv[1])
    examples = Path(__file__).resolve().parents[1] / "examples"
    verify(folder / "paths.csv", [folded(examples / f"{name}.folded") for name in ("baseline", "revised")])
    verify(folder / "cpu.csv", [cpu(folder / f"run{i}.cpuprofile") for i in range(2)])
    root = ET.parse(folder / "comparison.svg").getroot()
    assert len(root.findall(".//{http://www.w3.org/2000/svg}rect")) == 46
    assert (folder / "pair.stackgarden.json").read_bytes() == (folder / "reopened.json").read_bytes()
    print("SVG: 36 frames, 9 legend swatches and background. Project round trip is exact.")
