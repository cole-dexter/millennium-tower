import copy
import io
import tempfile
import unittest
from datetime import date
from pathlib import Path
from urllib.error import HTTPError

from catalog import catalog
from compare_reports import check_overlap
from discover import (
    CATALOG,
    INDEX,
    ROOT,
    PublicReader,
    ReviewRequired,
    atomic,
    compare,
    discover,
    encoded,
    parse_index,
    sha,
)
from pipeline import (
    REVIEW_FILE,
    check_sources,
    decode,
    project,
    read_json,
    validate_artifacts,
    verify,
)
from reconcile import compare_archive, review_revisions

FIXTURE = (Path(__file__).parent / "fixtures/index.html").read_bytes()
SAMPLE_PDF = b"%PDF-1.7\nsynthetic fixture\n%%EOF"


class Reply(io.BytesIO):
    def __init__(self, blob):
        super().__init__(blob)
        self.status = 200
        self.headers = {"Content-Length": str(len(blob))}


class Opener:
    def __init__(self, *replies):
        self.replies = list(replies)
        self.urls = []

    def open(self, request, timeout):
        self.urls.append(request.full_url)
        r = self.replies.pop(0)
        if type(r) is int:
            raise HTTPError(request.full_url, r, "status", {}, io.BytesIO(b""))
        if isinstance(r, Exception):
            raise r
        return Reply(r)


class DiscoveryTests(unittest.TestCase):
    def setUp(self):
        self.rows = parse_index(FIXTURE)

    def test_fixture_includes_supplement(self):
        self.assertEqual([r["number"] for r in self.rows], [2, 1])
        self.assertEqual(len(self.rows[0]["supplements"]), 1)

    def test_access_challenge_or_ambiguity(self):
        for blob in (
            b"<html>Check you're human</html>",
            FIXTURE.replace(b"002 for", b"001 for"),
            FIXTURE.replace(b"002 for", b"003 for"),
            FIXTURE.replace(b"media.api.sf.gov", b"bad.example"),
            FIXTURE.replace(b"fixture2.pdf", b"fixture1.pdf"),
        ):
            with self.subTest(blob=blob[:10]), self.assertRaises(ReviewRequired):
                parse_index(blob)

    def test_same_url_new_bytes_requires_review(self):
        previous = copy.deepcopy(self.rows)
        before = previous[0]
        before["sha256"] = sha(b"old")
        self.assertFalse(compare(previous, previous))
        self.rows[0]["sha256"] = sha(b"new")
        self.assertEqual(
            compare(previous, self.rows), [{"number": 2, "reason": "content revised"}]
        )
        with self.assertRaises(ReviewRequired):
            compare(previous, previous[1:])

    def test_candidate_idempotent_and_fail_closed(self):
        with tempfile.TemporaryDirectory() as temp:
            folder = Path(temp)
            op = Opener(b"", FIXTURE, b"", SAMPLE_PDF, FIXTURE, SAMPLE_PDF, 403)
            reader = PublicReader(opener=op, pause=lambda _: None)
            args = ([self.rows[1]], reader, folder, [], date(2026, 7, 28))
            first = discover(*args)
            path = folder / "candidate.json"
            last = path.stat().st_mtime_ns
            self.assertEqual(first["changes"], [{"number": 2, "reason": "new"}])
            self.assertEqual(discover(*args), first)
            with self.assertRaises(ReviewRequired):
                discover(*args)
            self.assertEqual(path.stat().st_mtime_ns, last)
            self.assertEqual(len(list(folder.glob("*.pdf"))), 1)

    def test_rate_limit_and_backoff(self):
        waits = []
        op = Opener(b"User-agent: *\nCrawl-delay: 4", 503, TimeoutError(), FIXTURE)
        self.assertEqual(
            PublicReader(opener=op, pause=waits.append).get(INDEX), FIXTURE
        )
        self.assertEqual(waits, [4, 8, 16])

    def test_no_redirects_retries_or_host_changes(self):
        for status in (302, 401, 403, 429):
            op = Opener(b"", status)
            reader = PublicReader(opener=op, pause=lambda _: None)
            with self.assertRaises(ReviewRequired):
                reader.get(INDEX)
            with self.assertRaises(ReviewRequired):
                reader.get("https://media.api.sf.gov.example.org/file.pdf")
            self.assertEqual(len(op.urls), 2)

    def test_robots_and_invalid_pdf(self):
        for policy, payload in [
            (b"User-agent: *\nDisallow: /documents", SAMPLE_PDF),
            (b"", b"<html/>"),
            (b"", b"%PDF-1.7 truncated"),
        ]:
            op = Opener(policy, payload)
            with self.assertRaises(ReviewRequired):
                PublicReader(opener=op, pause=lambda _: None).get(self.rows[0]["url"])
            if policy:
                self.assertEqual(len(op.urls), 1)

    def test_bounds(self):
        reader = PublicReader(opener=Opener(b"oversized"), pause=lambda _: None)
        with self.assertRaises(ReviewRequired):
            reader._read(INDEX, 3)

    def test_atomic_replacement(self):
        with tempfile.TemporaryDirectory() as tmp:
            f = Path(tmp) / "check"
            atomic(f, b"old")
            atomic(f, b"new")
            self.assertEqual(f.read_bytes(), b"new")
            self.assertEqual(list(f.parent.iterdir()), [f])

    def test_same_id_repeated_and_more_than_four_are_rejected(self):
        for numbers in [[2, 2], [1, 2, 3, 4, 5], [3]]:
            reader = PublicReader(opener=Opener(b"", FIXTURE), pause=lambda _: None)
            with (
                tempfile.TemporaryDirectory() as folder,
                self.assertRaises(ReviewRequired),
            ):
                discover(self.rows, reader, Path(folder), numbers, date(2026, 7, 29))

    def test_historical_retrieval_is_not_redated(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            index, prior = folder / "index", folder / "before"
            index.write_bytes(FIXTURE)
            row = self.rows[0]
            row.update(sha256=sha(SAMPLE_PDF), retrieved="2026-07-01")
            prior.write_bytes(encoded({"reports": self.rows}))
            result = catalog(index, folder, "2026-08-01", prior)
            self.assertEqual(result["reports"][0]["retrieved"], "2026-07-01")
            self.assertNotIn("retrieved", result["reports"][1])
            row["cityId"] += 1
            prior.write_bytes(encoded({"reports": self.rows}))
            with self.assertRaises(ReviewRequired):
                catalog(index, folder, "2026-08-01", prior)


class Revisions(unittest.TestCase):
    def setUp(self):
        original = read_json(ROOT / "public/data/observations.json")
        self.before = {
            "source": original["source"],
            "unit": "in",
            "series": [original["series"][0]],
        }
        self.after = copy.deepcopy(self.before)

    def test_additive_update_preserves_prior_data(self):
        self.after["series"][0]["rows"].append(["2026-07-21", 17.4, ""])
        result = compare_archive(self.before, self.after)
        self.assertEqual((result["added"], result["retained"]), (1, 352))
        self.assertFalse(result["changedOrRemoved"])

    def test_revision_requires_acknowledged_digest_and_reason(self):
        rows = self.after["series"][0]["rows"]
        rows[0][1] += 0.1
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            with self.assertRaises(ReviewRequired):
                review_revisions(self.before, self.after, {}, folder)
            digest = read_json(folder / "changes.json")["changeSha256"]
            review = {
                "revision": {
                    "changeSha256": digest,
                    "reason": "Synthetic test of a reviewed amendment",
                }
            }
            self.assertEqual(
                len(
                    review_revisions(self.before, self.after, review, folder)[
                        "changedOrRemoved"
                    ]
                ),
                1,
            )
            rows.pop()
            with self.assertRaises(ReviewRequired):
                review_revisions(self.before, self.after, review, folder)

    def test_changed_definitions_and_flags_are_substantive(self):
        self.after["series"][0]["baseline"] = "different"
        self.after["series"][0]["rows"][0][-1] = "early-history"
        result = compare_archive(self.before, self.after)
        self.assertEqual(len(result["definitionChanges"]), 1)
        self.assertEqual(len(result["changedOrRemoved"]), 1)
        self.after["source"]["number"] -= 1
        with self.assertRaises(ReviewRequired):
            compare_archive(self.before, self.after)


class Measurements(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.review = read_json(REVIEW_FILE)
        cls.raw = (ROOT / "data/raw/143-vertices.csv").read_bytes()
        cls.data = decode(cls.raw, cls.review)
        cls.catalog = read_json(CATALOG)

    def test_baseline_and_visual_checks(self):
        self.assertEqual(verify(self.data, self.review), 7749)

    def test_calibration_split_axis(self):
        spec = self.review["figures"]["05"]
        self.assertEqual(
            project(spec, "prism.east", spec["x0"], 193.095), ("2006-01-01", 0)
        )
        day, north = project(spec, "prism.north", 693.2756, 67.0696)
        self.assertEqual(day, "2026-07-21")
        self.assertAlmostEqual(north, 11.013, places=3)
        with self.assertRaises(ReviewRequired):
            project(spec, "prism.north", 693.2353, 67.0696)

    def test_references_never_cross(self):
        self.assertEqual(min(self.data["06", "planar.east"]), "2021-05-10")
        self.assertEqual(min(self.data["06", "prism.north"]), "2021-05-13")
        self.assertNotIn(("03", "LE-24"), self.data)
        self.assertEqual(max(self.data["03", "SM-32"]), "2021-09-27")
        self.assertNotIn("2017-02-15", self.data["05", "prism.north"])

    def test_conflicting_source_or_low_confidence_rejected(self):
        wrong = dict(self.review, state="candidate")
        with self.assertRaises(ReviewRequired):
            validate_artifacts(wrong, self.raw, self.catalog)
        with self.assertRaises(ReviewRequired):
            validate_artifacts(self.review, self.raw + b"\n", self.catalog)
        with self.assertRaises(ReviewRequired):
            check_sources(self.catalog, dict(self.review, sha256="a" * 64))

    def test_corrupted_prism_rejected(self):
        bad = copy.deepcopy(self.data)
        bad["06", "prism.north"]["2021-05-20"] = 0.5
        with self.assertRaises(ReviewRequired):
            verify(bad, self.review)
        self.assertTrue(check_overlap(self.data, bad)["conflicts"])

    def test_missing_not_implicitly_zero(self):
        old = {("02", "planar"): {"2020-01-10": 0}}
        self.assertTrue(check_overlap(old, {})["missing"])

    def test_duplicate_vertex(self):
        lines = self.raw.splitlines()
        with self.assertRaises(ReviewRequired):
            decode(b"\n".join([lines[0], lines[1], lines[1]]), self.review)


if __name__ == "__main__":
    unittest.main()
