"""Read the public DBI collection. Network operations only write to .review/.

Discovery is not a publisher. It never executes downloaded code, follows redirects
or parses an unreviewed PDF. Run extraction separately in a local environment.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys
import tempfile
import time
from datetime import UTC, date, datetime
from html.parser import HTMLParser
from http.client import HTTPException
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
from urllib.robotparser import RobotFileParser

ROOT = Path(__file__).resolve().parents[1]
REVIEW = ROOT / ".review"
CATALOG = ROOT / "public/data/sources.json"
INDEX = "https://www.sf.gov/resource--2022--monitoring-reports-about-millennium-tower-retrofit"
FILE = re.compile(r"https://media\.api\.sf\.gov/documents/[a-zA-Z0-9_.-]+\.pdf")
SUPP = re.compile(r"https://(?:www\.)?sf\.gov/sites/default/files/[\w./%()-]+\.pdf")
TITLE = re.compile(r"Monitoring Report (\d{1,4}) for 301 Mission retrofit")
AGENT = "MillenniumTowerTracker/1.0 (+https://github.com/cole-dexter/millennium-tower)"
MAX_DOCS = 4
MAX_BYTES = 96 * 1024 * 1024


class ReviewRequired(ValueError):
    """The response cannot be trusted for automatic discovery."""


def sha(blob: bytes) -> str:
    return hashlib.sha256(blob).hexdigest()


def atomic(path: Path, data: bytes) -> None:
    path.parent.mkdir(exist_ok=True, parents=True)
    if path.is_file() and path.read_bytes() == data:
        return
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
        try:
            f.write(data)
            f.flush()
            os.fsync(f.fileno())
        except BaseException:
            Path(f.name).unlink(missing_ok=True)
            raise
    os.replace(f.name, path)


def encoded(obj) -> bytes:
    return (json.dumps(obj, indent=2, ensure_ascii=False) + "\n").encode()


class CollectionHTML(HTMLParser):
    def __init__(self):
        super().__init__()
        self.inside = False
        self.payload = ""
        self.supplements = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if (
            tag == "script"
            and attrs.get("id") == "__NEXT_DATA__"
            and attrs.get("type") == "application/json"
        ):
            self.inside = True
        url = attrs.get("href") or ""
        if tag == "a" and SUPP.fullmatch(url):
            self.supplements.append(url)

    def handle_endtag(self, tag):
        if tag == "script":
            self.inside = False

    def handle_data(self, data):
        if self.inside:
            self.payload += data


def documents(value):
    if isinstance(value, list):
        for child in value:
            yield from documents(child)
    if isinstance(value, dict):
        if value.get("type") == "document":
            yield value["value"]
        else:
            for child in value.values():
                yield from documents(child)


def parse_index(blob: bytes) -> list[dict]:
    page_html = CollectionHTML()
    page_html.feed(blob.decode("utf-8"))
    if not page_html.payload:
        raise ReviewRequired(
            "No public collection payload. Possible access challenge or changed format."
        )
    page = json.loads(page_html.payload)["props"]["pageProps"]["page"]
    if (
        page["title"] != "Monitoring reports about the Millennium Tower retrofit"
        or page["primary_agency"]["title"] != "Department of Building Inspection"
    ):
        raise ReviewRequired("Unexpected collection or publisher")
    result = {}
    links = []
    for doc in documents(page["body"]):
        m = TITLE.fullmatch(doc["title"])
        if not m or not FILE.fullmatch(doc["file"]) or not isinstance(doc["id"], int):
            raise ReviewRequired("Unexpected document title, id or media URL")
        number = int(m[1])
        if number in result or number < 1:
            raise ReviewRequired(f"Duplicate or invalid report number {number}")
        desc = CollectionHTML()
        desc.feed(doc.get("description") or "")
        links.extend(desc.supplements)
        result[number] = {
            "number": number,
            "cityId": doc["id"],
            "url": doc["file"],
            "supplements": desc.supplements,
        }
        # A City catalogue date is neither the memo date nor a survey date.
        if doc.get("published_date"):
            published = date.fromisoformat(doc["published_date"]).isoformat()
            result[number]["cityPublished"] = published
    if not result or sorted(result) != list(range(1, max(result) + 1)):
        raise ReviewRequired("Missing numbered entries. Compare with DBI manually.")
    if sorted(links) != sorted(page_html.supplements):
        raise ReviewRequired("Check unassigned supplemental documents")
    if len({v["url"] for v in result.values()}) != len(result):
        raise ReviewRequired("One file linked to multiple report numbers")
    return [result[i] for i in sorted(result, reverse=True)]


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


class PublicReader:
    def __init__(self, *, opener=None, pause=time.sleep):
        self.opener = opener or build_opener(NoRedirect())
        self.pause = pause
        self.robots = {}
        self.interval = 3
        self.attempted = False

    def _read(self, url, limit, *, robots=False):
        for attempt in range(3):
            if self.attempted:
                self.pause(self.interval * (2**attempt))
            self.attempted = True
            try:
                req = Request(
                    url, headers={"User-Agent": AGENT, "Accept-Encoding": "identity"}
                )
                with self.opener.open(req, timeout=45) as response:
                    if response.status != 200:
                        raise ReviewRequired(f"Unexpected HTTP {response.status}")
                    length = int(response.headers.get("Content-Length", 0))
                    if length > limit:
                        raise ReviewRequired("Response too large")
                    body = response.read(limit + 1)
                    if len(body) > limit or (length and len(body) != length):
                        raise ReviewRequired("Oversized or truncated response")
                    return body
            except HTTPError as exc:
                # An absent robots file is not a successful content request. The
                # public object store returns XML AccessDenied for missing keys.
                if robots and exc.code in (404, 410):
                    return b""
                if (
                    robots
                    and url == "https://media.api.sf.gov/robots.txt"
                    and exc.code == 403
                    and b"<Code>AccessDenied</Code>" in exc.read(4096)
                ):
                    return b""
                if (
                    exc.code not in (500, 502, 503, 504)
                    or exc.headers.get("Retry-After")
                    or attempt == 2
                ):
                    raise ReviewRequired(
                        f"HTTP {exc.code} from {urlsplit(url).hostname}. Stop and review."
                    ) from exc
            except (TimeoutError, URLError):
                if attempt == 2:
                    raise
        raise ReviewRequired("Retries exhausted")

    def get(self, url: str) -> bytes:
        if url != INDEX and not FILE.fullmatch(url):
            raise ReviewRequired(
                "Only listed media files and the official collection are allowed"
            )
        host = urlsplit(url).netloc
        if host not in self.robots:
            robots_url = f"https://{host}/robots.txt"
            text = self._read(robots_url, 512000, robots=True).decode("utf-8")
            if "<html" in text.lower() or "<!doctype" in text.lower():
                raise ReviewRequired("Robots request returned HTML")
            rules = RobotFileParser(robots_url)
            rules.parse(text.splitlines())
            self.robots[host] = rules
            self.interval = max(self.interval, rules.crawl_delay(AGENT) or 0)
            rate = rules.request_rate(AGENT)
            if rate and rate.requests:
                self.interval = max(self.interval, rate.seconds / rate.requests)
        if not self.robots[host].can_fetch(AGENT, url):
            raise ReviewRequired(
                f"Collection policy disallows automated reads on {host}"
            )
        if url == INDEX:
            return self._read(url, 4 * 1024 * 1024)
        data = self._read(url, MAX_BYTES)
        if not data.startswith(b"%PDF-") or b"%%EOF" not in data[-2048:]:
            raise ReviewRequired("Document was not a complete PDF")
        return data


def compare(old: list[dict], new: list[dict]) -> list[dict]:
    previous = {o["number"]: o for o in old}
    if not previous.keys() <= {n["number"] for n in new}:
        raise ReviewRequired("Previously listed reports have disappeared")
    changes = []
    for row in new:
        before = previous.get(row["number"])
        reason = None
        if not before:
            reason = "new"
        elif any(
            before.get(k) != row.get(k)
            for k in ("url", "cityId", "supplements", "cityPublished")
        ):
            reason = "listing changed"
        elif row.get("sha256") and before.get("sha256") != row["sha256"]:
            reason = "content revised" if before.get("sha256") else "first retrieval"
        if reason:
            changes.append({"number": row["number"], "reason": reason})
    return changes


def discover(
    old: list[dict], reader, directory: Path, ids: list[int], today: date
) -> dict:
    index = reader.get(INDEX)
    current = parse_index(index)
    changed = compare(old, current)
    # Prioritize new documents, then detect in-place revision of the latest
    # and rotate across other reviewed files. Never crawl the archive in bulk.
    reviewed = sorted(
        o["number"]
        for o in old
        if o.get("sha256") and o["number"] != current[0]["number"]
    )
    rotation = [reviewed[(today.toordinal() // 7) % len(reviewed)]] if reviewed else []
    wanted = (
        ids
        or list(
            dict.fromkeys(
                [r["number"] for r in changed] + [current[0]["number"]] + rotation
            )
        )[:MAX_DOCS]
    )
    if (
        len(wanted) != len(set(wanted))
        or len(wanted) > MAX_DOCS
        or set(wanted) - {r["number"] for r in current}
    ):
        raise ReviewRequired(f"Choose up to {MAX_DOCS} distinct listed report numbers")
    for entry in current:
        if entry["number"] in wanted:
            pdf = reader.get(entry["url"])
            digest = sha(pdf)
            atomic(directory / f"{digest}.pdf", pdf)
            entry.update(sha256=digest, bytes=len(pdf), retrieved=today.isoformat())
    changes = compare(old, current)
    result = {
        "status": "review required" if changes else "no change in checked files",
        "checked": today.isoformat(),
        "index": INDEX,
        "indexSha256": sha(index),
        "fetched": wanted,
        "changes": changes,
        "reports": current,
    }
    atomic(directory / f"{sha(index)}.html", index)
    atomic(directory / "candidate.json", encoded(result))
    return result


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument(
        "--report",
        type=int,
        action="append",
        default=[],
        help="Fetch one listed ID (up to four per run)",
    )
    args = p.parse_args()
    today = datetime.now(UTC).date()
    try:
        old = json.loads(CATALOG.read_text())["reports"]
        result = discover(old, PublicReader(), REVIEW, args.report, today)
        status = {k: v for k, v in result.items() if k != "reports"}
        code = 2 if result["changes"] else 0
    except (
        OSError,
        HTTPException,
        ValueError,
        KeyError,
        TypeError,
        RecursionError,
    ) as exc:
        status = {
            "status": "unavailable",
            "checked": today.isoformat(),
            "detail": str(exc)[:200],
        }
        code = 1
    atomic(REVIEW / "status.json", encoded(status))
    # Only log structured fields, never markup from the response.
    print(json.dumps(status, ensure_ascii=True))
    print("Published data unchanged.")
    return code


if __name__ == "__main__":
    sys.exit(main())
