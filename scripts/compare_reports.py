"""Independent historical overlap check for reports with the reviewed page layout."""

import argparse
import copy
from pathlib import Path

from discover import CATALOG, REVIEW, ROOT, atomic, encoded
from extract import accepted_report, extract, require
from pipeline import REVIEW_FILE, decode, read_json

# Figure 03 and 06 caption dates checked independently of the chart coordinates.
CAPTIONS = {
    137: ("1/20/2025", "1/24/2025"),
    138: ("4/21/2025", "4/22/2025"),
    139: ("7/21/2025", "7/21/2025"),
    140: ("10/20/2025", "10/20/2025"),
    141: ("01/19/2026", "01/20/2026"),
    142: ("04/20/2026", "04/20/2026"),
}


def check_overlap(old, new):
    count = 0
    conflicts = []
    missing = []
    for key, curve in old.items():
        for day, value in curve.items():
            if key not in new or day not in new[key]:
                missing.append([*key, day])
            elif abs(value - new[key][day]) > 0.001:
                conflicts.append([*key, day])
            else:
                count += 1
    return {"match": count, "conflicts": conflicts, "missing": missing}


def compare_folder(folder: Path, current):
    released = read_json(REVIEW_FILE)
    all_curves = decode(current.read_bytes(), released)
    manifest = read_json(CATALOG)
    results = {}
    for n, dates in CAPTIONS.items():
        target = next(r for r in manifest["reports"] if r["number"] == n)
        spec = copy.deepcopy(released)
        spec.update(report=n, sha256=target["sha256"])
        for fig, day in zip(["03", "06"], dates, strict=True):
            frame = spec["figures"][fig]
            frame["title"] = frame["title"].split("THROUGH")[0] + "THROUGH " + day
        old = decode(extract(folder / f"{n}.pdf", spec), spec)
        result = check_overlap(old, all_curves)
        print(
            n,
            result["match"],
            "consistent,",
            len(result["conflicts"]),
            "revised,",
            len(result["missing"]),
            "missing",
            flush=True,
        )
        results[n] = result
    return results


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument(
        "--current",
        type=Path,
        default=ROOT / f"data/raw/{accepted_report()}-vertices.csv",
    )
    args = parser.parse_args()
    results = compare_folder(args.folder, args.current)
    atomic(REVIEW / "comparison.json", encoded(results))
    require(
        not any(v["conflicts"] or v["missing"] for v in results.values()),
        "Review overlap exceptions in .review/comparison.json",
    )
