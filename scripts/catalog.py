"""Build a candidate manifest from a saved official index and selected local PDFs."""

import argparse
import json
import re
from datetime import date, datetime
from pathlib import Path

from discover import (
    CATALOG,
    INDEX,
    REVIEW,
    ROOT,
    ReviewRequired,
    atomic,
    encoded,
    parse_index,
    sha,
)


def memo_date(value: str) -> str:
    return datetime.strptime(value, "%B %d, %Y").date().isoformat()


def describe(path: Path, report: int) -> dict:
    import pymupdf

    with pymupdf.open(path) as doc:
        text = " ".join(doc[0].get_text().split())
        subject = re.search(
            r"Subject: 301 Mission Retrofit Monitoring Report (\d+): Results as of (\w+ \d+, \d{4})",
            text,
        )
        issued = re.search(r"Date: (\w+ \d+, \d{4})", text)
        if not subject or not issued:
            raise ReviewRequired(f"Unexpected memo header on report {report}")
        if int(subject[1]) != report and (
            report != 20 or int(subject[1]) != 19 or "020-02" not in doc[4].get_text()
        ):
            raise ReviewRequired("File and memo number differ")
        meta = {
            "issued": memo_date(issued[1]),
            "asOf": memo_date(subject[2]),
            "sha256": sha(path.read_bytes()),
            "bytes": path.stat().st_size,
            "pages": len(doc),
        }
        if report == 20:
            meta["caution"] = (
                "City entry and Fig. 020-02 identify 020. Page 1 subject says 019. Used for schematic dimensions only."
            )
        return meta


def catalog(index: Path, folder: Path, checked: str, prior: Path = CATALOG) -> dict:
    blob = index.read_bytes()
    rows = parse_index(blob)
    previous = (
        {r["number"]: r for r in json.loads(prior.read_text())["reports"]}
        if prior.is_file()
        else {}
    )
    for row in rows:
        path = folder / f"{row['number']}.pdf"
        old = previous.get(row["number"])
        if path.is_file():
            row.update(describe(path, row["number"]), retrieved=checked)
        elif old and "sha256" in old:
            if old["cityId"] != row["cityId"] or old["url"] != row["url"]:
                raise ReviewRequired(
                    "Previously retrieved document was relisted. Recheck the file."
                )
            # Retain a past retrieval, including its own date, without
            # implying that the PDF was downloaded again with this listing.
            keys = [
                "issued",
                "asOf",
                "sha256",
                "bytes",
                "pages",
                "retrieved",
                "caution",
            ]
            row.update({k: old[k] for k in keys if k in old})
    refs = json.loads((ROOT / "data/references.json").read_text())
    return {
        "index": INDEX,
        "indexSha256": sha(blob),
        "checked": date.fromisoformat(checked).isoformat(),
        "publisher": "San Francisco Department of Building Inspection",
        "preparedBy": "Slate Geotechnical Consultants",
        "reports": rows,
        "references": refs,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("index", type=Path)
    parser.add_argument(
        "folder", type=Path, help="Local, vetted PDFs named by integer report number"
    )
    parser.add_argument(
        "--checked",
        required=True,
        help="Date when this snapshot was retrieved (YYYY-MM-DD)",
    )
    args = parser.parse_args()
    result = catalog(args.index, args.folder, args.checked)
    atomic(REVIEW / "sources.json", encoded(result))
    print(f"Staged {len(result['reports'])} reports in .review/sources.json")
