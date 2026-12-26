# Verification record

The December 26, 2026 checks exercised the released charts, app and production assets on Linux x64. [Data definitions and limitations](DATA.md) describe what the reported values mean. [The update guide](UPDATING.md) explains how to reproduce them.

## Local checks

| Check | Observed result |
| --- | --- |
| Clean installation | A separate export of commit `2050b63` installed 227 locked packages with `npm ci --ignore-scripts --no-audit --no-fund`. The app ran without PDF files or a preexisting build. |
| `npm run data:check` | 21,395 components, 7,749 raw baseline checks, 22 visual spot checks. Both normalized files matched byte for byte. |
| `npm run data:test` | 21 Python tests passed. Covers calibration, validation, access denial, bounds, retry timing, idempotency, gaps, duplicate entries, same-URL changes, stale retrieval dates and revision review. |
| `npm test` | 25 Vitest tests passed across two files. Covers endpoints, missing axes, dates, baselines, conversions, chart scales, malformed input, deep links, geometry and projected positions. |
| `npm run lint` and `npm run typecheck` | ESLint with zero warning allowance and strict TypeScript passed. Python checks passed with Ruff. |
| `npm run test:browser` | 23 passed, zero skipped, zero retries. The clean run completed in 44.2 s with two workers. |
| `npm audit --audit-level=moderate` | Zero known vulnerabilities reported for the locked dependency tree on the check date. |
| `npm run build` and `npm run build:cloudflare` | Both passed. The 18 files in `dist/` matched the packaged assets under `.cloudflare/output/v1/workers/default/assets/`. No deployment was performed. |

Tools used were Node.js 24.22.3, npm 11.19.1, Python 3.12.14, optional PyMuPDF 1.28.2, Playwright 1.66.1, Chromium 161.0.8219.4 and WebKit 27.2. The container used locally supplied Linux browser libraries. The workflow installs the browser dependencies on its runner.

## Browser coverage

| Playwright project | Checks | Scope |
| --- | ---: | --- |
| Desktop Chromium | 15 | GL rendering, 2D fallback, numerical scale ratios, source dates and units, comparison controls, archive filtering, pagination and downloads, playback, share and reload, keyboard, pointer, date cursor, errors, retry, accessibility and local requests |
| iPhone-size WebKit | 2 | Touch controls, reduced motion, archive, 390 × 844 and resizes at 320, 375 and 430 px widths |
| iPad-size WebKit | 2 | Touch controls, reduced motion, archive, 820 × 1180, portrait and landscape resizes at 768, 1024 and 1180 px widths |
| Phone Chromium | 4 | Touch and two-pointer pinch interactions, resizing at 360, 540, 900, 920 and 1280 px widths, accessibility and archive flow |

The phone and tablet profiles use touch emulation, including device scale factor 2 in browser tests. Actual Apple devices and physical GPU performance were outside this environment. The responsive tests check the document and key UI regions for horizontal overflow. Axe checked WCAG 2.0 and 2.1 A/AA tags in desktop explorer, table, sources, marker plan and phone explorer states. No automated violations remained in these states. Automated checks cover a subset of accessibility needs.

Projection tests compare the SVG annotation to an independent Three.js `OrthographicCamera` projection for four presets, five viewport sizes, three foundation or roof states and three zoom levels. Four world points per combination give 720 projected points. The fixture `east = −24 in, north = +12 in` maps to `x = −2 ft, z = −1 ft` at 1×. The browser separately verifies the 50×/1× horizontal ratio, the 100×/25× vertical ratio and calendar-coordinate alignment. No lever-arm or tilt-angle formula is used.

## Historical continuity

Re-extracting Report 143 from the local hash-verified PDF reproduced the raw vertices and normalized files exactly. A separate overlap pass used the earlier PDFs below. The tolerance was 0.001 in on unrounded chart coordinates. This checks historical continuity of Slate’s plots. It cannot assess the instruments’ physical precision.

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

[All five samples](performance.json) used the production Vite preview on loopback, one headless Chromium process, a fresh browser context per navigation, a 1440 × 920 CSS viewport, DPR 1 and SwiftShader software rendering. These are local lab timings. They exclude a public network and hardware acceleration.

| Indicator | Median | Range |
| --- | ---: | ---: |
| First contentful paint | 56 ms | 48–128 ms |
| First measurement in the DOM | 178 ms | 161–302 ms |
| Two animation frames after WebGL state | 510 ms | 491–806 ms |
| Navigation and resource requests | 9 | 9 |
| Browser-reported transfer | 375,951 bytes | 375,951 bytes |
| Decoded response bodies | 1,436,143 bytes | 1,436,143 bytes |

The measurements count the navigation and resource timing entries. The DOM and two-frame checks describe when the relevant UI was available. They are not field performance metrics. The CSV, original documents and external references load only on explicit request. Three.js is a separate chunk. The reference model redraws when the camera, layout or reference state changes. Date playback updates annotations and charts without a continuous WebGL loop.

Run `npm run build` and `npm run inspect:build` to write a fresh `.review/performance.json`. Add `-- --screenshots` to the second command to regenerate the images below. Screenshots use DPR 1 and reduced motion. Review the images before committing them.

[Explorer](screenshots/explorer.jpg) · [Cutaway](screenshots/cutaway.jpg) · [Marker map](screenshots/markers.jpg) · [Data table](screenshots/archive.jpg) · [WebGL fallback](screenshots/fallback.jpg) · [Phone](screenshots/phone.jpg) · [Tablet](screenshots/tablet.jpg)

## Privacy and release boundaries

The visitor-facing build is static. Its HTML, icon, fonts, styles, scripts and datasets all load from the same origin. The browser suite rejects unexpected third-party requests. No analytics, service accounts, geolocation, resident records or external tiles are used. Share links encode settings in the query string. Clipboard writes require a button press and can fall back to manual copy.

The release validates dates, component order, series, references, allowed report origins and source metadata before rendering. The [headers policy](../public/_headers) restricts connections and scripts to the same origin, blocks framing and object embedding and avoids sending a referrer. Inline styles support computed chart labels and UI dimensions. The preview server applies the policy for testing. A future deployment should verify the actual host’s headers.

The workflow definitions use commit-pinned actions, read-only repository permissions, ephemeral checkouts and no persisted credentials. Routine discovery inspects published objects as bytes. PDF parsing and dataset review are separate local tasks. No automatic commit, merge, public artifact upload, service activation or deployment is configured.
