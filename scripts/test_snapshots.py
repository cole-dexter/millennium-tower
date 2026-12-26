"""Provenance, revision and rollover checks. All fixtures run offline."""

import copy
import unittest

from discover import CATALOG, ROOT, ReviewRequired, encoded, sha
from pipeline import ACCEPTED, PUBLIC, check_sources, decode, read_json, review_path
from snapshots import SERIES, endpoints, pair, rotate, verify_snapshot


class AcceptedTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.catalog = read_json(CATALOG)
        cls.release = read_json(ACCEPTED)
        cls.archive = read_json(PUBLIC / "observations.json")
        cls.previous = cls.release["previous"]
        cls.current = cls.release["current"]

    def test_independent_snapshots_and_all_four_series(self):
        self.assertEqual(
            [s["source"]["number"] for s in (self.previous, self.current)], [142, 143]
        )
        for entry in (self.previous, self.current):
            review = read_json(review_path(entry["source"]["number"]))
            verify_snapshot(
                entry,
                check_sources(self.catalog, review),
                review,
                self.catalog["checked"],
            )
            self.assertEqual([s["id"] for s in entry["series"]], list(SERIES))
        self.assertNotEqual(self.previous["rawSha256"], self.current["rawSha256"])
        self.assertEqual(pair(self.previous, self.current, self.archive), self.release)
        self.assertFalse(self.release["revised"])

    def test_pinned_april_and_july_endpoints(self):
        self.assertEqual(
            [(e["day"], e["values"]) for e in self.previous["series"]],
            [
                ("2026-04-20", [-26.0, 11.1]),
                ("2026-04-20", [-24.5, 10.9]),
                ("2026-04-20", [1.41]),
                ("2026-04-20", [17.4]),
            ],
        )
        self.assertEqual(
            [(e["day"], e["values"]) for e in self.current["series"]],
            [
                ("2026-07-21", [-26.3, 11.0]),
                ("2026-07-20", [-24.5, 11.2]),
                ("2026-07-20", [1.46]),
                ("2026-07-20", [17.4]),
            ],
        )

    def test_underlying_chart_delta_is_visible_at_finer_resolution(self):
        raw = (ROOT / "data/raw/143-vertices.csv").read_bytes()
        curves = decode(raw, read_json(review_path(143)))

        def difference(fig):
            curve = curves[fig, "planar"]
            return curve["2026-07-20"] - curve["2026-04-20"]

        self.assertAlmostEqual(difference("03"), 0.048, places=3)
        self.assertAlmostEqual(difference("02"), difference("03"), places=3)
        self.assertEqual(round(difference("03"), 2), 0.05)
        self.assertEqual(self.current, endpoints(self.archive, sha(raw)))

    def test_modified_or_unreviewed_snapshot_fails(self):
        original = read_json(review_path(142))
        doc = check_sources(self.catalog, original)
        for fields in [
            {"rawSha256": "0" * 64},
            {"state": "pending"},
            {"notes": " "},
            {"snapshotSha256": "0" * 64},
            {"reviewDate": "1999-01-01"},
            {"reviewDate": "2099-01-01"},
            {"report": 141},
        ]:
            with self.subTest(fields=fields), self.assertRaises(ReviewRequired):
                verify_snapshot(
                    self.previous, doc, {**original, **fields}, self.catalog["checked"]
                )
        changed = copy.deepcopy(self.previous)
        changed["series"][0]["values"][0] = -1
        with self.assertRaises(ReviewRequired):
            verify_snapshot(changed, doc, original, self.catalog["checked"])

    def test_idempotent_report_is_not_a_second_interval(self):
        self.assertEqual(
            rotate(self.release, self.current, self.archive, {}), self.release
        )
        with self.assertRaises(ReviewRequired):
            rotate(self.release, self.previous, self.archive, {})

    def test_advance_after_distinct_acceptance(self):
        archive = copy.deepcopy(self.archive)
        archive["source"].update(
            number=144,
            url="https://example.invalid/fixture.pdf",
            sha256="a" * 64,
            issued="2026-09-02",
            asOf="2026-09-01",
        )
        prism = next(s for s in archive["series"] if s["id"] == SERIES[0])
        prism["rows"].append(["2026-09-01", -25.9, None, "incomplete-pair"])
        snapshot = endpoints(archive, "b" * 64)
        candidate = rotate(self.release, snapshot, archive, {})
        self.assertEqual(candidate["previous"], self.current)
        self.assertEqual(candidate["current"]["series"][0]["values"], [-25.9, None])
        self.assertEqual(candidate["current"]["series"][0]["flag"], "incomplete-pair")
        self.assertFalse(candidate["revised"])
        self.assertEqual(self.previous["source"]["number"], 142)

    def test_correction_needs_specific_digest_and_reason(self):
        corrected = copy.deepcopy(self.archive)
        corrected["source"]["sha256"] = "c" * 64
        snapshot = endpoints(corrected, "d" * 64)
        proof = sha(encoded(self.current))
        for approval in [
            {},
            {"replacesSnapshot": proof},
            {"replacesSnapshot": "e" * 64, "correctionReason": "fixture"},
        ]:
            with self.assertRaises(ReviewRequired):
                rotate(self.release, snapshot, corrected, approval)
        candidate = rotate(
            self.release,
            snapshot,
            corrected,
            {"replacesSnapshot": proof, "correctionReason": "fixture"},
        )
        self.assertEqual(candidate["previous"], self.previous)
        self.assertEqual(candidate["current"], snapshot)

    def test_old_reading_or_flag_edits_are_never_hidden(self):
        for column, value in [(1, -14.9), (-1, "incomplete-pair")]:
            archive = copy.deepcopy(self.archive)
            next(s for s in archive["series"] if s["id"] == SERIES[0])["rows"][0][
                column
            ] = value
            with self.assertRaises(ReviewRequired):
                pair(self.previous, self.current, archive)
            result = pair(self.previous, endpoints(archive, "f" * 64), archive)
            self.assertEqual(result["revised"], [SERIES[0]])

    def test_duplicate_or_missing_series_and_units_fail(self):
        series = self.archive["series"]
        target = next(s for s in series if s["id"] == SERIES[2])
        for change in [
            {"series": [*series, target]},
            {"series": [s for s in series if s != target]},
            {"unit": "cm"},
        ]:
            with self.assertRaises(ReviewRequired):
                endpoints({**self.archive, **change}, "a" * 64)
        for source in [
            {"number": 143},
            {"url": self.current["source"]["url"]},
            {"sha256": self.current["source"]["sha256"]},
        ]:
            with self.assertRaises(ReviewRequired):
                pair(
                    {**self.previous, "source": {**self.previous["source"], **source}},
                    self.current,
                    self.archive,
                )
