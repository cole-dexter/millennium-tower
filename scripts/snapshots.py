"""Small, independently reproducible endpoints for two consecutive accepted releases."""

from __future__ import annotations

import re
from datetime import date

from discover import encoded, sha
from extract import require

SERIES = (
    "roof.prism.history",
    "roof.planar.history",
    "settlement.planar.retrofit",
    "settlement.planar.history",
)
PROFILE = ("id", "method", "baseline", "columns", "figure", "page", "error", "decimals")
SOURCE = ("number", "url", "issued", "asOf", "sha256")


def history_digest(rows):
    # This covers all published days (including gaps in components), values and flags.
    return sha(encoded(rows))


def endpoints(archive, raw_sha):
    require(archive["unit"] == "in", "Unexpected unit in report snapshot")
    entries = []
    for key in SERIES:
        matches = [s for s in archive["series"] if s["id"] == key]
        require(len(matches) == 1, f"Missing or duplicate summary series: {key}")
        series = matches[0]
        rows = series["rows"]
        require(rows, f"No observations in {key}")
        day, *values, flag = rows[-1]
        entries.append(
            {
                **{k: series[k] for k in PROFILE},
                "day": day,
                "values": values,
                "flag": flag,
                "historySha256": history_digest(rows),
            }
        )
    return {
        "source": {k: archive["source"][k] for k in SOURCE},
        "rawSha256": raw_sha,
        "series": entries,
    }


def verify_snapshot(snapshot, doc, review, checked):
    require(
        review["state"] == "reviewed"
        and review["report"] == doc["number"]
        and review["sha256"] == doc["sha256"]
        and date.fromisoformat(doc["issued"])
        <= date.fromisoformat(review["reviewDate"])
        <= date.fromisoformat(checked)
        and re.fullmatch(r"[0-9a-f]{64}", snapshot["rawSha256"])
        and review["notes"].strip()
        and snapshot["source"] == {k: doc[k] for k in SOURCE}
        and snapshot["rawSha256"] == review["rawSha256"]
        and review.get("snapshotSha256") == sha(encoded(snapshot)),
        "Snapshot differs from the reviewed source, raw file or endpoint checksum",
    )


def pair(previous, current, archive):
    """Retain the actual earlier release. Never infer it by slicing the new one."""
    a, b = previous["source"], current["source"]
    require(
        a["number"] < b["number"]
        and a["issued"] <= b["issued"]
        and a["asOf"] <= b["asOf"]
        and a["sha256"] != b["sha256"]
        and a["url"] != b["url"],
        "Expected two different accepted reports in publication order",
    )
    require(
        current == endpoints(archive, current["rawSha256"]),
        "Current snapshot is not this archive",
    )
    for snapshot in (previous, current):
        require(
            [s["id"] for s in snapshot["series"]] == list(SERIES),
            "Missing or duplicate snapshot series",
        )
    revised = []
    for old in previous["series"]:
        series = next(s for s in archive["series"] if s["id"] == old["id"])
        prior = [r for r in series["rows"] if r[0] <= old["day"]]
        if history_digest(prior) != old["historySha256"]:
            revised.append(old["id"])
    return {
        "version": 1,
        "unit": "in",
        "axes": "project east, project north, down",
        "previous": previous,
        "current": current,
        "revised": revised,
    }


def rotate(released, snapshot, archive, review):
    """Advance on acceptance only. A same-number correction cannot become a new interval."""
    now, candidate = released["current"]["source"], snapshot["source"]
    require(candidate["number"] >= now["number"], "Cannot roll back the accepted pair")
    if candidate["number"] == now["number"]:
        if released["current"] != snapshot:
            require(
                review.get("replacesSnapshot") == sha(encoded(released["current"]))
                and review.get("correctionReason", "").strip(),
                "Same-report revision requires replacesSnapshot and correctionReason",
            )
        previous = released["previous"]
    else:
        previous = released["current"]
    return pair(previous, snapshot, archive)
