# Verification record

The December 26, 2026 checks exercised the released charts, app and production assets on Linux x64. [Data definitions and limitations](DATA.md) describe what the reported values mean. [The update guide](UPDATING.md) explains how to reproduce them.

## Local checks

| Check | Observed result |
| --- | --- |
| Clean installation | A separate export of the proposed tree installed all 227 locked packages with `npm ci --ignore-scripts --no-audit --no-fund`. The app ran without PDF files or a preexisting build. |
| `npm run data:check` | 21,395 components, 7,749 raw baseline checks and 22 visual spot checks for 143. The normalized files, source manifest and accepted endpoints matched byte for byte. |
| `npm run data:test` | 30 Python tests passed. Covers snapshots, correction approval, interval rotation, calibration, validation, access denial, bounds, retry timing, idempotency, gaps, duplicate entries, same-URL changes, stale retrieval dates and revision review. |
| `npm test` | 44 Vitest tests passed across four files. Covers equivalent angles, report and study comparisons, file integrity, endpoints, missing axes, dates, baselines, conversions, chart scales, malformed input, deep links, geometry and projected positions. |
| `npm run lint` and `npm run typecheck` | ESLint with zero warning allowance and strict TypeScript passed. Python checks passed with Ruff. |
| `npm run test:browser` | 40 passed with two workers, zero skipped and zero retries. |
| `npm audit --audit-level=moderate` | Zero known vulnerabilities reported for the locked dependency tree on the check date. |
| `npm run build` and `npm run build:cloudflare` | Both passed. The 22 files in `dist/` matched the packaged assets under `.cloudflare/output/v1/workers/default/assets/`. No deployment was performed. |

Tools used were Node.js 24.22.3, npm 11.19.1, Python 3.12.14, optional PyMuPDF 1.28.2, Playwright 1.66.1, Chromium 161.0.8219.4 and WebKit 27.2. The container used locally supplied Linux browser libraries. The workflow installs the browser dependencies on its runner.

## Browser coverage

| Playwright project | Checks | Scope |
| --- | ---: | --- |
| Desktop Chromium | 27 | Report links, pending releases, stale and conflicting data, equivalent angle guides, study checks, ZIP and XLSX handling, GL rendering, 2D fallback, numerical scale ratios, source dates and units, comparison controls, archive filtering, pagination and downloads, playback, share and reload, keyboard, pointer, date cursor, errors, retry, accessibility and local requests |
| iPhone-size WebKit | 4 | ZIP and XLSX fixture, touch comparison flows, reduced motion, archive, 390 × 844 and resizes at 320, 375 and 430 px widths |
| iPad-size WebKit | 3 | Report, angle and study views, touch controls, reduced motion, archive, 820 × 1180, portrait and landscape resizes at 768, 1024 and 1180 px widths |
| Phone Chromium | 6 | Report, angle and study views, touch and two-pointer pinch interactions, resizing at 360, 540, 900, 920 and 1280 px widths, accessibility and archive flow |

The phone and tablet profiles use touch emulation, including device scale factor 2 in browser tests. Actual Apple devices and physical GPU performance were outside this environment. The responsive tests check the document and key UI regions for horizontal overflow. Axe checked WCAG 2.0 and 2.1 A/AA tags in desktop explorer, report comparison, angle, study, table, sources, marker plan, phone explorer, all three new mobile dialogs and the active phone study overlay. No automated violations remained in these states. Automated checks cover a subset of accessibility needs.

Projection tests compare the SVG annotation to an independent Three.js `OrthographicCamera` projection for four presets, five viewport sizes, three foundation or roof states and three zoom levels. Four world points per combination give 720 projected points. The fixture `east = −24 in, north = +12 in` maps to `x = −2 ft, z = −1 ft` at 1×. The browser separately verifies the 50×/1× horizontal ratio, the 100×/25× vertical ratio and calendar-coordinate alignment. The tower projection does not use a lever arm. A separate real-scale guide tests the angular conversion against the historical survey height.

## Entry point and study coverage

A read-only mobile WebKit visit to [the existing live site](https://millennium.co-dex.io/) returned HTTPS 200 with the expected content security policy. The live root showed 26.3 in west on July 21 and switching to Settlement showed 17.4 in down on July 20. In separate contexts, Chromium desktop and WebKit phone used the same HTTPS origin with **all requests intercepted and fulfilled locally** from the proposed build under that policy. All three new views, date-specific link generation and reloading the satellite view passed. These checks made no deployment. The new features have not been tested on a live release.

**Publisher files.** An independent reviewer verified both original SHA-256 digests against [study provenance](../data/study.json) and ran `openStudy` and `overlap` from [commit a986bd8](https://github.com/cole-dexter/millennium-tower/commit/a986bd8652d56a7bfb654d5dbf6d043fb810b321) in Vitest with the `@xmldom/xmldom` DOMParser polyfill. The ZIP and XLSX each passed row and checkpoint checks and reproduced all [Report 143 overlap counts](STUDY.md#independent-cross-check-against-report-143), including the maximum planar discrepancy of 0.863 in rounded to thousandths. A separate openpyxl reading confirmed July 9, 2020 for both final complete roof pairs and March 1, 2017 for the satellite pair. This review preceded the public roof date correction. The original files have not been run through a browser end to end.

**Browser coverage.** The [public checkpoint test](../tests/comparisons.spec.ts) checks the July 9 study chart, matching Slate observation, timeline cursor, tower vectors and shared link for each roof method. The [workbook test](../tests/reader.spec.ts) uses a separate in-memory build whose two expected hashes match only a [synthetic fixture](../tests/workbook.ts). It checks both ZIP and XLSX through the file picker, worksheet references, date serials, cached values, missing cells, partial pairs, marker selection, mismatch navigation, file removal and reload. The production parser rejects the fixture. A separate isolated run of `study:review` confirmed both paths and that an unexpected set of overlaps stops the audit. See [rights and reproduction](STUDY.md).

## Historical continuity

The December 26 DBI check found no change to the listing or PDFs 142 and 143. Both PDFs were independently re-extracted using their own reviewed calibrations. Report 142 yielded 21,255 vertices, 7,679 baseline comparisons and 12 spot checks. Its snapshot digest matched `a75b2b636461b21dd3f003020467b344f136280e7e158bccbb8c9ee31cef54bf`. Report 143 reproduced its raw vertices and normalized files exactly. Its snapshot digest matched `b6c774496e1a3dff8cba624546c5deb61dbb4d5808170dd40590350fab9c6987`. The [comparison notes](DATA.md#what-changed-between-accepted-reports) record the dates and separate chart allowances. A separate overlap pass used the earlier PDFs below. The tolerance was 0.001 in on unrounded chart coordinates. This checks historical continuity of Slate’s plots. It cannot assess the instruments’ physical precision.

| Earlier report | Matching components in 143 | Revised | Missing |
| --- | ---: | ---: | ---: |
| 137 | 20,567 | 0 | 0 |
| 138 | 20,699 | 0 | 0 |
| 139 | 20,839 | 0 | 0 |
| 140 | 20,991 | 0 | 0 |
| 141 | 21,115 | 0 | 0 |
| 142 | 21,255 | 0 | 0 |
| **Total repeated occurrences** | **125,466** | **0** | **0** |

The earlier checks include [Report 140’s relative settlement figure](https://media.api.sf.gov/documents/10.24.2025_Monitoring_Report_140.pdf#page=8) and [Report 141’s figure list](https://media.api.sf.gov/documents/1.27.2026_Monitoring_Report_141.pdf#page=3). See the [cross-report checker](../scripts/compare_reports.py), [source manifest](../public/data/sources.json) and [calibration record](../data/reviews/143.json).

## Performance and screenshots

[The first five samples](performance.json) used the production Vite preview on loopback, one headless Chromium process, a fresh browser context per navigation, a 1440 × 920 CSS viewport, DPR 1 and SwiftShader software rendering. These are local lab timings. They exclude a public network and hardware acceleration.

| Indicator | Median | Range |
| --- | ---: | ---: |
| First contentful paint | 48 ms | 32–112 ms |
| First measurement in the DOM | 165 ms | 150–290 ms |
| Two animation frames after WebGL state | 599 ms | 491–3,298 ms |
| Navigation and resource requests | 9 | 9 |
| Browser-reported transfer | 386,140 bytes | 386,140 bytes |
| Decoded response bodies | 1,468,289 bytes | 1,468,289 bytes |

The first of five model loads took 3,298 ms. To check that outlier, a [separate paired run](comparison-performance.json) alternated nine fresh contexts each for the PR and an independent production build of `b23eadbe7094434c912c6548f1768145c1645af1`. Both ran in the same Chromium process. The prior build went first on odd pairs. Its first model load took 2,150 ms. PR model loads ranged from 436 to 813 ms in the paired run. These samples show launch variability and cannot establish its cause.

| Paired medians | Prior main | Proposed build |
| --- | ---: | ---: |
| First contentful paint | 48 ms | 48 ms |
| First measurement | 163 ms | 174 ms |
| Two frames after WebGL state | 545 ms | 579 ms |
| Requests | 9 | 9 |
| Transferred bytes | 375,951 | 386,140 |

The proposed build added 10,189 transferred bytes on the default route, about 2.7%. Run `npm run inspect:build -- --baseline /absolute/path/to/previous/dist` with a trusted earlier build to reproduce the paired experiment. Results go to `.review/comparison-performance.json`.

Both performance records above used `39cb8caea1ecad73fc325f1614e73cca43856ce4`. After small wording changes in the angle and study panels, a [five-sample repeat](final-performance.json) measured a median first paint of 64 ms (44–104 ms), first reading at 212 ms (169–264 ms) and two frames after WebGL at 627 ms (471–917 ms). Every navigation used 9 requests and transferred 386,143 bytes.

The measurements count the navigation and resource timing entries. The DOM and two-frame checks describe when the relevant UI was available. They are not field performance metrics. The CSV, original documents and external references load only on explicit request. The study inspector and workbook reader are separate lazy chunks. Three.js is a separate chunk. The reference model redraws when the camera, layout or reference state changes. Date playback updates annotations and charts without a continuous WebGL loop.

Run `npm run build` and `npm run inspect:build` to write a fresh `.review/performance.json`. Add `-- --screenshots` to the second command to regenerate the images below. Screenshots use DPR 1 and reduced motion. Review the images before committing them.

[Explorer](screenshots/explorer.jpg) · [Changes](screenshots/changes.jpg) · [Angle](screenshots/angle.jpg) · [Study](screenshots/study.jpg) · [Planar comparison](screenshots/planar-review.jpg) · [Satellite overlay](screenshots/comparison.jpg) · [Phone study](screenshots/phone-study.jpg) · [Phone overlay](screenshots/phone-comparison.jpg) · [Cutaway](screenshots/cutaway.jpg) · [Marker map](screenshots/markers.jpg) · [Data table](screenshots/archive.jpg) · [WebGL fallback](screenshots/fallback.jpg) · [Phone](screenshots/phone.jpg) · [Tablet](screenshots/tablet.jpg)

## Privacy and release boundaries

The visitor-facing build is static. Its HTML, icon, fonts, styles, scripts and datasets all load from the same origin. The browser suite rejects unexpected third-party requests. No analytics, service accounts, geolocation, resident records or external tiles are used. Share links encode settings in the query string. The optional workbook is verified in tab memory before parsing. The tests check that no file contents are stored in local or session storage, no credentials are needed and no submission occurs. Clipboard writes require a button press and can fall back to manual copy.

The release validates dates, component order, series, references, allowed report origins and source metadata before rendering. The [headers policy](../public/_headers) restricts connections and scripts to the same origin, blocks framing and object embedding and avoids sending a referrer. Inline styles support computed chart labels and UI dimensions. The preview server applies the policy for testing. A future deployment should verify the actual host’s headers.

The workflow definitions use commit-pinned actions, read-only repository permissions, ephemeral checkouts and no persisted credentials. Routine discovery inspects published objects as bytes. PDF parsing and dataset review are separate local tasks. No automatic commit, merge, public artifact upload, service activation or deployment is configured.
