"""Extract reviewed vector paths, never OCR estimates or raster color samples.

Requires the optional requirements.txt environment. Ordinal matching is only
allowed for a vetted file with a complete, visually checked legend and scale.
A candidate output still needs numerical checks AND manual review.
"""

from __future__ import annotations

import argparse
import csv
import io
import itertools
import json
import re
from pathlib import Path

from discover import REVIEW, ROOT, ReviewRequired, atomic, sha

MARKERS = [f"SM-{i:02d}" for i in (9, 10, 11, 14, *range(17, 35), 87)] + [
    f"LE-{i:02d}" for i in (1, 4, 17, 18, 19, 21, 23, 24)
]
ROOF = {
    "6633ff": "planar.east",
    "ff0000": "prism.east",
    "0068d0": "planar.north",
    "009933": "prism.north",
}
HEADER = ("report", "figure", "path", "label", "vertex", "x_pt", "y_pt")


def accepted_report():
    number = json.loads((ROOT / "data/accepted.json").read_bytes())["current"][
        "source"
    ]["number"]
    require(type(number) is int and number > 0, "Invalid accepted report")
    return number


def color(path) -> str:
    return "".join(f"{round(c * 255):02x}" for c in path.get("color") or ())


def require(condition, message):
    if not condition:
        raise ReviewRequired(message)


def series_paths(page, figure, number, spec):
    text = " ".join(page.get_text().split())
    require(
        spec["title"] in text and f"{number:03d}-{figure}" in text,
        "Unexpected caption or date",
    )
    require(
        page.rotation == 0
        and round(page.rect.width) == 792
        and round(page.rect.height) == 612,
        "Page geometry changed",
    )
    paths = page.get_cdrawings()
    lines = [
        (i, p) for i, p in enumerate(paths) if p.get("color") and len(p["items"]) > 5
    ]
    if figure == "03":
        # Ignore the separate black trend ray starting at the final observation.
        # The settlement observations all start on the May 10 baseline.
        lines = [
            (i, p)
            for i, p in lines
            if not (color(p) == "000000" and p["rect"][0] > 400)
        ]
    # Guard against new axis ranges and hidden scaling changes as well as new
    # paths. On the reviewed pages all chart grids are light gray.
    require(
        f"1/1/{spec['year'] % 100:02}" in text
        and f"1/1/{spec['endYear'] % 100:02}" in text,
        "Missing date axis labels",
    )
    grids = [p["rect"] for p in paths if color(p) == "cccccc"]
    for left, y in grid_checks(figure, spec):
        require(
            any(
                abs(x1 - left) < 0.01
                and abs(y1 - y) < 0.01
                and abs(x2 - x1 - spec["width"]) < 0.01
                and abs(y2 - y1) < 0.01
                for x1, y1, x2, y2 in grids
            ),
            f"Unrecognized grid on Figure {figure}",
        )
    if figure in ("02", "03"):
        labels = re.findall(r"SM-\d+|LE-\d+|Planar", text)
        require(labels == MARKERS + ["Planar"], "Marker legend changed")
        # The legend still lists LE-24 in Fig 03, but its historical path
        # ends in 2020 and has no retrofit baseline. SM-32 has only 21 points.
        labels = [
            label if label != "Planar" else "planar"
            for label in labels
            if label != "LE-24" or figure == "02"
        ]
        require(len(lines) == len(labels), "Unexpected number of marker paths")
        legend = [
            color(p)
            for p in paths
            if len(p["items"]) == 1
            and color(p)
            and p["rect"][1] > 310
            and p["rect"][3] < 448
            and 6 < p["rect"][2] - p["rect"][0] < 16
            and p["rect"][3] == p["rect"][1]
        ]
        # Check ordered colors including the repeated groups, not just a set.
        expected = ["ff0000"] * 3 + [
            "6633ff",
            "1389ff",
            "6633ff",
            "6633ff",
            "0000ff",
            "1389ff",
            "6633ff",
            "0000ff",
            "0000ff",
            "1389ff",
            "1389ff",
            "6633ff",
            "0000ff",
            "6633ff",
            "339966",
            "1389ff",
            "1389ff",
            "339966",
            "339966",
            "6633ff",
            "339966",
            "339966",
            "6633ff",
            "6633ff",
            "6633ff",
            "6633ff",
            "339966",
        ]
        expected += ["339966"] if figure == "02" else []
        expected.append("000000")
        require(
            [color(p) for _, p in lines] == expected, "Marker stroke sequence changed"
        )
        full_legend = (
            expected if figure == "02" else [*expected[:-1], "339966", "000000"]
        )
        require(" ".join(full_legend) in " ".join(legend), "Marker legend key changed")
    else:
        require(
            "East and North Positive" in text
            and "Prism E-W Planar E-W Planar N-S Prism N-S" in text,
            "Unrecognized roof sign convention or legend",
        )
        require(
            len(lines) == 4 and {color(p) for _, p in lines} == set(ROOF),
            "Unexpected roof paths",
        )
        labels = [ROOF[color(p)] for _, p in lines]
    for (i, path), label in zip(lines, labels, strict=True):
        items = path["items"]
        require(
            all(x[0] == "l" for x in items)
            and all(a[2] == b[1] for a, b in itertools.pairwise(items)),
            "Expected connected line vertices",
        )
        yield i, label, [items[0][1]] + [x[2] for x in items]


def grid_checks(figure, spec):
    tests = {
        "02": [0, 4, 20],
        "03": [0, 0.5, 2.5],
        "05": [2, -10, -26],
        "06": [5, 0, -9],
    }
    for i in tests[figure]:
        yield spec["x0"], spec["y0"] + spec["ptPerIn"] * i
    if "north" in spec:
        north = spec["north"]
        for i in [2, 8, 12]:
            yield north["x0"], north["y0"] + north["ptPerIn"] * i


def extract(pdf: Path, review: dict) -> bytes:
    import pymupdf

    require(sha(pdf.read_bytes()) == review["sha256"], "Unreviewed PDF checksum")
    output = io.StringIO()
    writer = csv.writer(output, lineterminator="\n")
    writer.writerow(HEADER)
    number = review["report"]
    with pymupdf.open(pdf) as doc:
        require(
            f"Monitoring Report {number}" in " ".join(doc[0].get_text().split()),
            "Memo number mismatch",
        )
        for fig, spec in review["figures"].items():
            page = doc[spec["page"] - 1]
            for i, label, points in series_paths(page, fig, number, spec):
                for j, (x, y) in enumerate(points):
                    writer.writerow([number, fig, i, label, j, f"{x:.4f}", f"{y:.4f}"])
    return output.getvalue().encode()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pdf", type=Path)
    parser.add_argument(
        "--review", type=Path, default=ROOT / f"data/reviews/{accepted_report()}.json"
    )
    args = parser.parse_args()
    review = json.loads(args.review.read_text())
    data = extract(args.pdf, review)
    dest = REVIEW / f"{review['report']}-vertices.csv"
    atomic(dest, data)
    print(f"{dest}: {len(data.splitlines()) - 1} points, SHA-256 {sha(data)}")
