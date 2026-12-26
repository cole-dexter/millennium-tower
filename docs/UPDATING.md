# Reviewing a monitoring report

[Data definitions](DATA.md) · [Verification](VERIFICATION.md) · [Discovery workflow](../.github/workflows/discovery.yml)

The tracker is static. A browser loads the released JSON files from the same origin. Only a maintainer’s reviewed change can update the public data. The discovery job has read-only GitHub permissions, runs no PDF parser and uploads no documents or credentials.

## Check the public listing

From the repository root with Python 3.12, run one of these commands.

```sh
python3 scripts/discover.py
python3 scripts/discover.py --report 143
```

The first command checks the [official DBI collection](https://www.sf.gov/resource--2022--monitoring-reports-about-millennium-tower-retrofit). It prioritizes new or relisted documents, the newest report and a weekly rotation of previously retrieved documents. The second command checks the full listing but retrieves only the specified PDF. Up to four distinct listed IDs may be requested per run. There is no bulk archive crawl.

The [scheduled workflow](../.github/workflows/discovery.yml) is configured for Tuesdays at 16:19 UTC on the default branch of `cole-dexter/millennium-tower`. GitHub may delay runs and [disables scheduled workflows in public repositories after 60 days of inactivity](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule). Check [Actions](https://github.com/cole-dexter/millennium-tower/actions/workflows/discovery.yml) for the latest attempt. A workflow on an unmerged branch has no active default-branch schedule. The same review process applies following a local check.

For maintainers using a local scheduler instead, this optional crontab entry uses the host’s time zone. Substitute the absolute checkout path, keep only one schedule and monitor its output. No installer modifies a local crontab.

```cron
19 16 * * 2 cd /absolute/path/to/millennium-tower && python3 scripts/discover.py
```

| Exit | Meaning | Maintainer action |
| ---: | --- | --- |
| 0 | No change in checked files | Keep the existing release. A successful check covers only the files listed in `fetched`. |
| 1 | Listing or source unavailable, blocked, malformed or unexpected | Inspect the status and official index manually. Keep the previous dataset. |
| 2 | New listing, first retrieval or revision | Review the candidate. A changed hash on an unchanged URL counts as a revision. |

Each local run writes `.review/status.json`. A successful read stages `.review/candidate.json`, a hash-named HTML snapshot and hash-named PDF files. Files are replaced atomically on the same filesystem and unchanged bytes are left alone. A failed attempt leaves the last complete candidate in place. Always check the current status and hashes before using a cached candidate. CI reports a summary and fails visibly on 1 or 2. Its private working files expire with the runner. Repeat locally to review.

### Access boundaries

The reader identifies this repository in its user agent. It reads the public page’s embedded JSON and verifies the collection, agency, sequential report IDs, published file URLs and supplemental links. It never calls the site’s private endpoints, guesses file names or follows redirects. It permits only the fixed `www.sf.gov` collection and listed `media.api.sf.gov/documents/` PDFs. It enforces a minimum three-second interval, honors longer robots delays, caps the index at 4 MiB and each PDF at 96 MiB and allows at most three attempts with backoff for transient failures.

The media object store served the explicit public document URLs but returned an XML access-denied response for its own `/robots.txt` key. Only that exact robots-file response is treated as unavailable rules. A disallow rule, a content request denied by the host, a challenge page, a rate limit, an unexpected redirect or an ambiguous listing stops the run. Do not circumvent access controls. See [RFC 9309 section 2.3.1.3](https://www.rfc-editor.org/rfc/rfc9309#section-2.3.1.3) for unavailable robots files. Revisit host policies before a new release.

## Reproduce the existing release

`npm run data:check` and `npm run data:test` are network-free and use only the standard library and committed files. Parsing a PDF is a separate, optional local step. Review the source URL and hash first. Use a disposable, least-privilege local environment with no secrets for document parsing. Review incoming documents with a maintained viewer. Never run embedded attachments, macros or downloaded scripts.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install --only-binary=:all: --require-hashes -r requirements.txt
python3 scripts/discover.py --report 142 --report 143
```

Continue only if the source and file match the reviewed version. The current release can be reconstructed as follows.

```sh
prior=b46ff4f0d518f95a6dea86122e782a3774a4a7d29c50b81cbfdc0b4d9aba34c8
.venv/bin/python scripts/extract.py ".review/$prior.pdf" --review data/reviews/142.json
python3 scripts/pipeline.py snapshot --review data/reviews/142.json
hash=02e96b31e6ddde262285f205c852cfb37a12fba4bd4ff8d5a5a0c97a22bd7b32
.venv/bin/python scripts/extract.py ".review/$hash.pdf" --review data/reviews/143.json
cmp .review/143-vertices.csv data/raw/143-vertices.csv
python3 scripts/pipeline.py snapshot
python3 scripts/pipeline.py stage
cmp .review/accepted.json data/accepted.json
cmp .review/observations.csv public/data/observations.csv
cmp .review/observations.json public/data/observations.json
python3 scripts/pipeline.py check
```

The snapshot command independently computes the four endpoints and per-series history digests from each PDF's vertex file. For approved reviews it verifies both the raw CSV and snapshot checksums. It writes `.review/<number>-snapshot.json` only and can be used to check an earlier release without a rollback. The standard offline check rebuilds the current record, authenticates the previous record against the reviewed digests, then compares all earlier series histories through their old endpoints. The two accepted snapshots are stored in [data/accepted.json](../data/accepted.json).

The approved file’s embedded drawing paths support vector extraction. The script checks the file hash before opening it, then checks the memo, page geometry, axis labels, grid coordinates, legend, stroke order, path counts and ordered line continuity. If a later PDF is rasterized, changes its legend, omits an older marker or uses a new scale, stop automatic extraction. Develop a separate reviewed calibration and add supporting tests. Never fill unknown values by carrying a point forward.

## Review a new or revised document

1. **Separate dates and identities.** Start a review branch. Inspect `.review/status.json` and the numbered entries in `.review/candidate.json`. Verify the City source, memo title, report number, file size and content digest. Read the full memo, notes and relevant instrument panels. Treat publication, monitoring cutoff, individual measurement dates, date of retrieval and date of review separately. A new report can be listed while its measurements remain pending.

2. **Stage a manifest.** Put only locally vetted PDFs fetched for this snapshot in `.review/vetted/`, named by the integer ID, for example `143.pdf`. Use the hash-named saved HTML and the actual check date. Replace the values below with the local snapshot. The catalog tool retains verified metadata, including the original retrieval date, for unchanged links it did not retrieve again. If a prior document was relisted, explicitly retrieve and review the new file.

```sh
mkdir -p .review/vetted
cp ".review/$hash.pdf" .review/vetted/143.pdf
index=$(python3 -c 'import json; print(json.load(open(".review/status.json"))["indexSha256"])')
checked=$(python3 -c 'import json; print(json.load(open(".review/status.json"))["checked"])')
.venv/bin/python scripts/catalog.py ".review/$index.html" .review/vetted --checked "$checked"
```

3. **Inspect figures visually.** Render the relevant pages locally. This is an example for 143, using Poppler. Keep these images and PDFs out of the repository.

```sh
pdftoppm -f 5 -l 11 -scale-to 1750 -png ".review/$hash.pdf" .review/chart
pdftoppm -f 18 -l 18 -scale-to 1750 -png ".review/$hash.pdf" .review/chart
```

Check start and end ticks, positive directions, units, split-axis scales, dates printed in captions, marker IDs, legend order, repeated stroke colors, gaps and projection rays. Look for revised baselines, missing endpoints, prism replacements, relocation corrections and logger outages. Mark uncertain segments explicitly. Confirm any geographic rotation or vertical lever arm independently before changing the displacement-only model.

4. **Prepare a candidate calibration.** Copy the [review template](../data/reviews/143.json) to `.review/review.json`. Set `state` to `candidate`. Remove the old `rawSha256`, `snapshotSha256`, review date and any prior correction approvals. Replace the ID, PDF checksum, page numbers, titles, actual axes, last plotted dates, counts, visual samples, allowances and notes. Record multiple independent approximate readings per panel, including its end date. Use the original graphic at review scale. Never use computed values as the visual targets. Update the extractor for a materially changed layout and cover it with a fixture before relying on it.

```sh
.venv/bin/python scripts/extract.py ".review/$hash.pdf" --review .review/review.json
python3 scripts/pipeline.py snapshot --review .review/review.json --sources .review/sources.json
python3 scripts/pipeline.py stage --review .review/review.json --sources .review/sources.json
```

5. **Reconcile.** Staging checks count, chronology, series identity, sample tolerances, endpoint dates, baseline agreement, missing components and unit conventions. It then compares normalized rows against the release. `.review/changes.json` distinguishes additions, retained readings, edits, removals and changes of definition. A conflict blocks staging. Investigate each conflict against both versions. For a verified correction only, the review record may contain a `revision` object with the exact `changeSha256` and a written `reason` tied to the source. Rerun staging. A further edit invalidates that acknowledgment. An unresolved conflict stays unpublished.

**Compare consecutive acceptances.** Staging writes a proposed `.review/accepted.json`. A new report number advances the previous snapshot to the last accepted current snapshot. The script never constructs an earlier release by slicing the latest chart. The only use of a common date cutoff is to detect changes to previously accepted days, values or flags. A revised history stays identified under `revised` and the UI withholds that difference even after correction review. A same-number correction preserves the old interval and requires `replacesSnapshot` (the exact previous `snapshotSha256` for that number) plus a nonempty `correctionReason`. This is in addition to any row-level revision review. A rollback, changed source order or identical release pair cannot be staged.

Check the historical prism and planar components separately, along with both average settlement datums. Verify all four endpoint dates and figure links against the new PDF. Do not publish a missing method under a fallback identity. The UI withholds a delta if a component is absent, flagged, from an incompatible reference or carried over on the same day. A newly listed but unaccepted PDF does not advance the pair. If a revised source cannot be resolved, keep the reviewed release and record the pending source review.

An optional historical overlap audit uses separately retrieved numbered files `137.pdf` through `142.pdf` in a local directory. The comparison script checks their specific captions and known checksums. Preserve prior files locally and review its frozen assumptions before extending to a differently laid out report.

```sh
.venv/bin/python scripts/compare_reports.py .review/historical
```

6. **Review the release as one change.** Inspect the staged JSON, CSV, comparison and visual samples. Confirm the date ranges, latest per-method observations, labels, quality notes, stale notice, source links and hashes. Update marker positions, flags, milestone facts and fixtures where the sources warrant it. Preserve earlier provenance. For a same-number revision, keep the prior version identifiable in Git history.

After review, set `state` to `reviewed` and record the actual `reviewDate`, notes, `rawSha256` and `snapshotSha256`. The last value is printed by `snapshot` and must match the SHA-256 of the independently reviewed snapshot file. Run both commands again with the reviewed settings. Add the raw vertex file under `data/raw/` and the review record under `data/reviews/`. Install the staged `accepted.json` under `data/` and all three staged release files under `public/data/` together. The default calibration and raw paths follow the accepted current number. Keep earlier review records.

Refresh the evidence, release-specific test expectations and documentation. Check optional manifest-only updates against the unchanged observation source. Keep the [Stewart overlap counts](STUDY.md#independent-cross-check-against-report-143) pinned to their comparison edition. Changing that edition requires a separate workbook cross-check. No scheduled process downloads the workbook.

```sh
npm run check
npm run test:browser
npm audit --audit-level=moderate
npm run build:cloudflare
npm run inspect:build -- --screenshots
git diff --check
```

Review the diff and open a pull request. The verification workflow checks previously released rows against the PR base when available. Do not commit full PDFs, cached HTML, local paths, credentials or viewer images. Neither script nor workflow publishes a dataset or deploys a site automatically.
