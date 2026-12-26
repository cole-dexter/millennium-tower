"""Deterministic, network-free review and publication checks (standard library)."""

from __future__ import annotations

import argparse
import csv
import io
import json
import math
import re
from collections import defaultdict
from datetime import date, timedelta
from pathlib import Path

from discover import (
    CATALOG,
    FILE,
    INDEX,
    REVIEW,
    ROOT,
    SUPP,
    ReviewRequired,
    atomic,
    encoded,
    sha,
)
from extract import HEADER, MARKERS, accepted_report, require
from reconcile import review_revisions
from snapshots import endpoints, pair, rotate, verify_snapshot

ACCEPTED = ROOT / "data/accepted.json"
PUBLIC = ROOT / "public/data"
SHA = re.compile(r"[a-f0-9]{64}")


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def review_path(number):
    require(type(number) is int and number > 0, "Invalid accepted report")
    return ROOT / f"data/reviews/{number}.json"


REVIEW_FILE = review_path(accepted_report())


def check_sources(catalog, review):
    reports = catalog["reports"]
    ids = [r["number"] for r in reports]
    require(
        catalog["index"] == INDEX and SHA.fullmatch(catalog["indexSha256"]),
        "Wrong index",
    )
    require(
        ids and ids == list(range(ids[0], 0, -1)), "Missing or duplicate report number"
    )
    require(len({r["url"] for r in reports}) == len(ids), "Duplicate document URL")
    for row in reports:
        require(FILE.fullmatch(row["url"]), "Invalid media URL")
        require(
            all(SUPP.fullmatch(link) for link in row["supplements"]),
            "Invalid supplement",
        )
        if "sha256" in row:
            require(
                SHA.fullmatch(row["sha256"]) and row["bytes"] > 0 and row["pages"] > 0,
                "Missing file metadata",
            )
            require(
                date.fromisoformat(row["asOf"])
                <= date.fromisoformat(row["issued"])
                <= date.fromisoformat(row["retrieved"])
                <= date.fromisoformat(catalog["checked"]),
                "Invalid order of source dates",
            )
        else:
            require(
                not set(row).intersection(
                    {"issued", "asOf", "retrieved", "bytes", "pages"}
                ),
                "Unverified metadata attached to a listing",
            )
        if "cityPublished" in row:
            require(
                date.fromisoformat(row["cityPublished"])
                <= date.fromisoformat(catalog["checked"]),
                "Unexpected index date",
            )
    doc = next((r for r in reports if r["number"] == review["report"]), None)
    require(
        doc and doc.get("sha256") == review["sha256"],
        "Wrong or unverified source version",
    )
    require(
        catalog["references"] == read_json(ROOT / "data/references.json"),
        "Reference drift",
    )
    require(
        all(r["url"].startswith("https://") for r in catalog["references"]),
        "Invalid source URL",
    )
    return doc


def project(spec, label, x, y):
    """PDF points to calendar day and inches. Calendar span includes leap days."""
    axis = spec.get("north", spec) if label.endswith(".north") else spec
    start, end = date(spec["year"], 1, 1), date(spec["endYear"], 1, 1)
    offset = (x - axis["x0"]) * (end - start).days / spec["width"]
    require(
        math.isfinite(offset) and abs(offset - round(offset)) <= 0.01,
        "Ambiguous date, recalibrate x",
    )
    measured = start + timedelta(days=round(offset))
    value = (y - axis["y0"]) / axis["ptPerIn"]
    require(
        start <= measured <= date.fromisoformat(spec["through"])
        and math.isfinite(value)
        and abs(value) < 50,
        "Outside reviewed chart range",
    )
    return measured.isoformat(), value


def decode(raw, review):
    curves = defaultdict(dict)
    ids = {}
    reader = csv.DictReader(io.StringIO(raw.decode()))
    require(tuple(reader.fieldnames or ()) == HEADER, "Unexpected raw schema")
    for row in reader:
        fig, label = row["figure"], row["label"]
        require(
            int(row["report"]) == review["report"] and fig in review["figures"],
            "Wrong provenance",
        )
        key = fig, label
        path = int(row["path"])
        require(ids.setdefault(key, path) == path, "Conflicting path IDs")
        series = curves[key]
        day, value = project(
            review["figures"][fig], label, float(row["x_pt"]), float(row["y_pt"])
        )
        require(
            (not series or day > next(reversed(series)))
            and int(row["vertex"]) == len(series),
            "Duplicate, reversed or missing vertex",
        )
        series[day] = value
    return curves


def verify(curves, review):
    expected = {
        (fig, label)
        for fig in ["02", "03"]
        for label in [*MARKERS, "planar"]
        if not (fig == "03" and label == "LE-24")
    }
    expected.update(
        (fig, f"{method}.{axis}")
        for fig in ["05", "06"]
        for method in ["prism", "planar"]
        for axis in ["east", "north"]
    )
    require(set(curves) == expected, "Changed coverage or labels")
    for fig, label, day, target, tolerance in review["sampleChecks"]:
        v = curves[fig, label].get(day)
        require(
            v is not None and abs(v - target) <= tolerance,
            f"Visual check failed: {fig} {label} {day} = {v}",
        )
    for fig, spec in review["figures"].items():
        checks = [row for row in review["sampleChecks"] if row[0] == fig]
        require(
            len(checks) >= 2 and any(row[2] == spec["through"] for row in checks),
            "Each panel needs multiple visual checks including its final date",
        )
        entries = [c for (f, _), c in curves.items() if f == fig]
        require(max(max(c) for c in entries) == spec["through"], f"Wrong cutoff: {fig}")
        require(sum(map(len, entries)) == review["counts"][fig], "Wrong figure count")
    compared = 0
    for (fig, label), values in curves.items():
        if fig not in ("03", "06"):
            continue
        anchor = "2021-05-13" if label.startswith("prism.") else "2021-05-10"
        absolute = curves["02" if fig == "03" else "05", label]
        require(
            min(values) == anchor and abs(values[anchor]) < 0.0001,
            f"Baseline moved: {label}",
        )
        for day, v in values.items():
            # A diagnostic identity only. Both series are published from their
            # own original panels and never reconstructed from one another.
            require(
                day in absolute and abs(absolute[day] - absolute[anchor] - v) < 0.001,
                f"Baseline reconciliation failed: {fig} {label} {day}",
            )
            compared += 1
    for fig in ("05", "06"):
        require(
            curves[fig, "planar.north"].keys() == curves[fig, "planar.east"].keys(),
            "Planar roof dates differ",
        )
        gaps = curves[fig, "prism.east"].keys() ^ curves[fig, "prism.north"].keys()
        require(
            gaps == ({"2017-01-15", "2017-02-15"} if fig == "05" else set()),
            "Check incomplete pairs",
        )
    return compared


def normalize(curves, review, catalog, doc):
    position = read_json(ROOT / "data/markers.json")
    left, top, right, bottom = position["bounds"]
    require(sorted(position["centers"]) == sorted(MARKERS), "Marker geometry mismatch")
    locations = {
        k: [round((x - left) / (right - left), 3), round((y - top) / (bottom - top), 3)]
        for k, (x, y) in position["centers"].items()
    }
    require(
        all(0 <= v <= 1 for pair in locations.values() for v in pair),
        "Marker beyond map",
    )
    output = {
        "version": 1,
        "source": doc,
        "checked": catalog["checked"],
        "latestListed": catalog["reports"][0]["number"],
        "unit": "in",
        "quality": "approximate · digitized PDF vector",
        "datePrecision": "nearest plotted day",
        "locations": locations,
        "series": [],
    }
    csv_text = io.StringIO()
    writer = csv.writer(csv_text, lineterminator="\n")
    writer.writerow(
        [
            "observation_date",
            "series_id",
            "method",
            "marker",
            "baseline",
            "axis",
            "positive",
            "value_in",
            "quality",
            "approximate",
            "reading_allowance_in",
            "date_precision",
            "flag",
            "report",
            "issued",
            "figure",
            "pdf_page",
            "url",
            "sha256",
        ]
    )
    for fig, spec in review["figures"].items():
        roof = fig in ("05", "06")
        relative = fig in ("03", "06")
        layer = "roof" if roof else "settlement"
        reference = "retrofit" if relative else "history"
        labels = ["prism", "planar"] if roof else ["planar", *MARKERS]
        for label in labels:
            if not roof and (fig, label) not in curves:
                continue
            columns = ["east", "north"] if roof else ["down"]
            series = [
                curves[fig, f"{label}.{col}" if roof else label] for col in columns
            ]
            baseline = (
                ("2021-05-13" if label == "prism" else "2021-05-10")
                if relative
                else ("plumb reference" if roof else "historical datum of Figure 02")
            )
            method = (
                "prism"
                if label == "prism"
                else "planar"
                if label == "planar"
                else "marker"
            )
            id_ = f"{layer}.{label}.{reference}"
            group = {
                "id": id_,
                "layer": layer,
                "method": method,
                "marker": label if method == "marker" else None,
                "reference": reference,
                "baseline": baseline,
                "figure": fig,
                "page": spec["page"],
                "columns": columns,
                "error": spec["error"],
                "decimals": spec["decimals"],
                "rows": [],
            }
            output["series"].append(group)
            for day in sorted(set().union(*series)):
                values = []
                flags = []
                if method == "prism":
                    if "2025-01-01" <= day <= "2025-01-24":
                        flags.append("adjusted-prism")
                    elif "2025-04-02" <= day <= "2025-04-22":
                        flags.append("restored-prism")
                if day in ("2017-01-15", "2017-02-15") and method == "prism":
                    flags.append("incomplete-pair")
                if label == "SM-27" and day < "2009-05-11":
                    flags.append("early-history")
                flag = "|".join(flags)
                for col, s in zip(columns, series, strict=True):
                    if day not in s:
                        values.append(None)
                        continue
                    value = round(s[day], spec["decimals"]) or 0
                    values.append(value)
                    axis = {
                        "east": "project E-W",
                        "north": "project N-S",
                        "down": "vertical",
                    }[col]
                    writer.writerow(
                        [
                            day,
                            id_,
                            method,
                            group["marker"],
                            baseline,
                            axis,
                            col,
                            value,
                            "digitized vector",
                            "true",
                            spec["error"],
                            "nearest plotted day",
                            flag,
                            doc["number"],
                            doc["issued"],
                            fig,
                            spec["page"],
                            f"{doc['url']}#page={spec['page']}",
                            doc["sha256"],
                        ]
                    )
                group["rows"].append([day, *values, flag])
    normalized = (
        json.dumps(output, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
        + "\n"
    )
    return {
        "observations.json": normalized.encode(),
        "observations.csv": csv_text.getvalue().encode(),
    }


def validate_artifacts(review, raw, catalog, *, release=True):
    if release:
        require(
            review["state"] == "reviewed" and sha(raw) == review["rawSha256"],
            "Unreviewed data or raw checksum drift",
        )
    doc = check_sources(catalog, review)
    if release:
        require(
            doc["issued"] <= review["reviewDate"] <= catalog["checked"]
            and review["notes"].strip(),
            "Missing review evidence or inconsistent dates",
        )
    curves = decode(raw, review)
    compared = verify(curves, review)
    require(
        all(spec["through"] <= doc["asOf"] for spec in review["figures"].values()),
        "Survey after memo cutoff",
    )
    outputs = normalize(curves, review, catalog, doc)
    count = sum(len(c) for c in curves.values())
    require(
        outputs["observations.csv"].count(b"\n") == count + 1,
        "Lost observations during normalization",
    )
    print(
        f"{count:,} verified chart vertices, {compared:,} baseline comparisons, {len(review['sampleChecks'])} visual checks"
    )
    return outputs


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("action", choices=["check", "stage", "snapshot"])
    p.add_argument("--review", type=Path, default=REVIEW_FILE)
    p.add_argument("--sources", type=Path, default=CATALOG)
    args = p.parse_args()
    check = args.action == "check"
    review = read_json(args.review)
    raw = (ROOT / "data/raw" if check else REVIEW) / f"{review['report']}-vertices.csv"
    blob = raw.read_bytes()
    catalog = read_json(args.sources)
    approved = check or review["state"] == "reviewed"
    results = validate_artifacts(review, blob, catalog, release=approved)
    archive = json.loads(results["observations.json"])
    snapshot = endpoints(archive, sha(blob))
    print("Endpoint snapshot SHA-256:", sha(encoded(snapshot)))
    if approved:
        verify_snapshot(
            snapshot, check_sources(catalog, review), review, catalog["checked"]
        )
    if args.action == "snapshot":
        atomic(REVIEW / f"{review['report']}-snapshot.json", encoded(snapshot))
        return
    released = read_json(ACCEPTED)
    if check:
        previous = released["previous"]
        old_review = read_json(review_path(previous["source"]["number"]))
        verify_snapshot(
            previous, check_sources(catalog, old_review), old_review, catalog["checked"]
        )
        require(
            released == pair(previous, snapshot, archive),
            "Accepted pair or history revisions differ from release",
        )
    if not check:
        review_revisions(
            read_json(PUBLIC / "observations.json"),
            archive,
            review,
            REVIEW,
        )
        candidate = rotate(released, snapshot, archive, review)
        atomic(REVIEW / "accepted.json", encoded(candidate))
    for filename, blob in results.items():
        if check:
            require(
                (PUBLIC / filename).read_bytes() == blob, f"Stale output: {filename}"
            )
        else:
            atomic(REVIEW / filename, blob)
    print(
        "Release matches source and review."
        if check
        else "Staged in .review/. No published files changed."
    )


if __name__ == "__main__":
    try:
        main()
    except ReviewRequired as exc:
        raise SystemExit(str(exc)) from exc
