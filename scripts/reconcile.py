"""Compare two normalized archives by series, observation date and component.

A revision can correct historical values, dates, flags or reference states. It
needs its own review even when all calibrations and visual checks still pass.
"""

import argparse
import json
from pathlib import Path

from discover import REVIEW, ROOT, ReviewRequired, atomic, encoded, sha
from extract import require


def flatten(archive):
    rows = {}
    definitions = {}
    for series in archive["series"]:
        name = series["id"]
        require(name not in definitions, "Duplicate series during revision check")
        fields = [
            "method",
            "marker",
            "layer",
            "reference",
            "baseline",
            "columns",
            "error",
            "decimals",
        ]
        definitions[name] = {k: series[k] for k in fields}
        for date, *values, flag in series["rows"]:
            for axis, value in zip(series["columns"], values, strict=True):
                key = name, date, axis
                require(key not in rows, "Duplicate observation during revision check")
                if value is not None:
                    rows[key] = [value, flag]
    return rows, definitions


def compare_archive(before, after):
    require(
        before["unit"] == after["unit"] == "in", "Unit changes require a schema review"
    )
    require(
        after["source"]["number"] >= before["source"]["number"],
        "Cannot roll back the reviewed source",
    )
    old, definitions = flatten(before)
    new, revised = flatten(after)
    edits = []
    for key in sorted(old):
        if old[key] != new.get(key):
            edits.append([*key, old[key], new.get(key)])
    metadata = [
        [name, definitions[name], revised.get(name)]
        for name in sorted(definitions)
        if definitions[name] != revised.get(name)
    ]
    return {
        "previousPdf": before["source"]["sha256"],
        "nextPdf": after["source"]["sha256"],
        "added": len(new.keys() - old.keys()),
        "retained": len(old) - len(edits),
        "definitionChanges": metadata,
        "changedOrRemoved": edits,
    }


def review_revisions(before, after, review, directory):
    diff = compare_archive(before, after)
    digest = sha(encoded(diff))
    atomic(directory / "changes.json", encoded({**diff, "changeSha256": digest}))
    print(f"{diff['retained']:,} retained and {diff['added']:,} added components")
    if diff["changedOrRemoved"] or diff["definitionChanges"]:
        approval = review.get("revision", {})
        require(
            approval.get("changeSha256") == digest
            and isinstance(approval.get("reason"), str)
            and approval["reason"].strip(),
            "Prior readings or definitions changed. Review .review/changes.json before proceeding.",
        )
    return diff


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("before", type=Path)
    args = parser.parse_args()
    try:
        before = json.loads(args.before.read_bytes())
        after = json.loads((ROOT / "public/data/observations.json").read_bytes())
        number = int(after["source"]["number"])
        review = json.loads((ROOT / f"data/reviews/{number}.json").read_bytes())
        review_revisions(before, after, review, REVIEW)
    except ReviewRequired as exc:
        raise SystemExit(str(exc)) from exc
