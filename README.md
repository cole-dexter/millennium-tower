# Millennium Tower Tracker

An interactive history of roof displacement and foundation settlement at 301 Mission Street in San Francisco. Explore a survey date, compare a prism reading with a planar estimate, inspect a basement marker or follow the measurement back to its original chart.

![Desktop explorer showing the July 21, 2026 prism observation on the schematic glass tower, the project axes and the historical timeline](docs/screenshots/explorer.jpg)

**Independent, periodic observations.** This is a record of published measurements. It cannot establish current conditions, diagnose damage, predict future behavior, assess structural safety or provide investment advice. The model stays upright. A scaled pin shows the reported offset against a conceptual reference.

## What the archive covers

The [San Francisco DBI collection](https://www.sf.gov/resource--2022--monitoring-reports-about-millennium-tower-retrofit) was checked **December 26, 2026**. The last numbered item in that snapshot was [Slate Monitoring Report 143](https://media.api.sf.gov/documents/07.27.2026_Monitoring_Report_143.pdf#page=1), issued July 27. Its overall cutoff of July 23 includes instruments outside this tracker.

| Series | Last plotted day | Approximate observation | Source |
| --- | --- | --- | --- |
| Prism survey, from plumb | July 21, 2026 | 26.3 in west, 11.0 in north | [Fig. 05](https://media.api.sf.gov/documents/07.27.2026_Monitoring_Report_143.pdf#page=10) |
| Planar roof estimate, from plumb | July 20, 2026 | 24.5 in west, 11.2 in north | [Fig. 05](https://media.api.sf.gov/documents/07.27.2026_Monitoring_Report_143.pdf#page=10) |
| Planar average settlement, historical datum | July 20, 2026 | 17.4 in down | [Fig. 02](https://media.api.sf.gov/documents/07.27.2026_Monitoring_Report_143.pdf#page=7) |
| Prism change from May 13, 2021 | July 21, 2026 | 8.3 in west, 4.0 in north | [Fig. 06](https://media.api.sf.gov/documents/07.27.2026_Monitoring_Report_143.pdf#page=11) |
| Planar roof change from May 10, 2021 | July 20, 2026 | 7.4 in west, 3.7 in north | [Fig. 06](https://media.api.sf.gov/documents/07.27.2026_Monitoring_Report_143.pdf#page=11) |
| Planar average change from May 10, 2021 | July 20, 2026 | 1.46 in down | [Fig. 03](https://media.api.sf.gov/documents/07.27.2026_Monitoring_Report_143.pdf#page=8) |

Directions follow the **project grid**. The official series are approximate chart readings. The app keeps signed components separate across methods, dates and reference states. The [angle guide](docs/screenshots/angle.jpg) uses Stewart et al.’s historical 185.0 m mat-to-prism height. The July 21 prism offset would correspond to about **0.224°** over that distance. Current target and datum continuity are unverified, so this geometric equivalent cannot establish actual lean.

The archive includes **21,395 component readings** in 67 series across 1,306 distinct plotted days. An early path starts September 20, 2006, with a location caveat. The planar series start May 11, 2009 and the prisms start December 15, 2016. The [source manifest](public/data/sources.json) distinguishes 143 numbered reports, 58 supplemental links and 13 numbered PDFs actually retrieved and hashed. The latest cumulative charts supply the observations.

[Observation CSV](public/data/observations.csv) · [Compact JSON](public/data/observations.json) · [Raw vertices](data/raw/143-vertices.csv) · [Data definitions and evidence](docs/DATA.md)

## Compare reports and the original study

**What changed since the last report?** compares the [accepted snapshots](data/accepted.json) of [Report 142](https://media.api.sf.gov/documents/4.29.2026_Monitoring_Report_142.pdf#page=10) and [Report 143](https://media.api.sf.gov/documents/07.27.2026_Monitoring_Report_143.pdf#page=10). From April 20 to July 21 the prism pair shows about 0.3 in west. The planar roof series shows about 0.3 in north through July 20. The May 10, 2021–relative average shows about 0.05 in down through July 20. Both historical averages round to 17.4 in on the coarser chart. Open the [breakdown](docs/screenshots/changes.jpg) for signs, chart allowances, figures and date links.

**Compare study** opens the [Stewart et al. case history](https://doi.org/10.1061/JGGEFK.GTENG-10244) for 2006–2020. The public layer has five factual checkpoints, including the March 1, 2017 satellite pair, and a comparison of the overlapping series. The [planar review](docs/screenshots/planar-review.jpg) preserves 77 differing components. Full dated series and individual study marks require the unmodified ASCE supplement opened locally. Redistribution rights for the full workbook are unconfirmed. See [coverage, source checks and local import](docs/STUDY.md) for the exact limitations.

[Original study](docs/screenshots/study.jpg) · [Satellite on the tower](docs/screenshots/comparison.jpg) · [Phone comparison](docs/screenshots/phone-comparison.jpg)

## Explore the model

- **Roof deflection** shows horizontal components for one survey method. Compare the plumb reference with the change since May 2021. Zoom, orbit or choose a project elevation or plan view. At 1×, inches can be smaller than a pixel. The default 50× multiplies just the roof displacement.
- **Settlement** uses positive down and a separate vertical scale, initially 25×. Compare the completed cutaway with the original piles only. Open **Marker plan** to select an individual level point. The plan colors encode values at the selected date.
- **Timeline** plays plotted dates. Drag or tap the chart, step between observations or open the date picker. An optional interpolation mode illustrates short intervals. A missing component stays missing. The model never projects past the record.
- **Data table** filters and sorts the original plotted dates and opens any row in the explorer. **Sources** links to the City files and research. **Share** copies a date-specific URL. On small screens the menu opens the archive.
- **Keyboard** controls include arrows to orbit the focused scene, plus and minus to zoom, Home to reset and Escape to leave enlarged view. On the timeline, arrows step, Home and End reach the endpoints and Page Up or Page Down moves about three months. The static diagram, data table and charts work without WebGL.

[Cutaway](docs/screenshots/cutaway.jpg) · [Marker plan](docs/screenshots/markers.jpg) · [Phone](docs/screenshots/phone.jpg) · [Tablet](docs/screenshots/tablet.jpg) · [Table](docs/screenshots/archive.jpg) · [2D fallback](docs/screenshots/fallback.jpg)

## Run locally

Use Node.js 24 with npm and Python 3.12. The browser app needs no account, API key, database or PDF download.

```sh
npm ci --ignore-scripts
npm run dev
```

Open the local address printed by Vite. For the study overlay, use `/?series=roof.planar.history&date=2017-03-01&study=satellite`. Other examples include `/?series=roof.prism.history&date=2023-01-23&view=plan&scale=25` or `/?series=settlement.LE-01.retrofit&view=plan&unit=cm`.

## Verify and package

```sh
npm run check
npx playwright install --with-deps chromium webkit
npm run test:browser
npm audit --audit-level=moderate
npm run build:cloudflare
```

`npm run check` reproduces the release data offline, runs the Python and TypeScript tests, lints, type-checks and builds `dist/`. To serve the production build locally, run `npm run preview`. Browser tests use their own loopback server. See [verification and performance](docs/VERIFICATION.md) for the measured results.

The default bundle serves from the root of a static host. `npm run build:cloudflare` packages a Workers assets-only project using [Cloudflare's typed configuration](https://developers.cloudflare.com/cf/projects/cloudflare-config/) and the Vite plugin. The output is under `.cloudflare/output/v1/`. The existing hostname is `millennium.co-dex.io`. This packaging step does not change DNS or deploy the site. Hosts other than Cloudflare should apply the policy in [public/_headers](public/_headers).

## Keep it current

The [weekly discovery workflow](.github/workflows/discovery.yml) checks the official listing and a bounded set of document hashes. It has read-only repository permissions. A new report, revision or unavailable source leaves the reviewed data in place and calls for review. Scheduled checks run from the default branch once the workflow is accepted there. Use [the update guide](docs/UPDATING.md) to reproduce extraction, reconcile changes and review a candidate.

## Credits

A project for [Cole Dexter](https://github.com/cole-dexter). Slate Geotechnical Consultants prepared the monitoring reports for the Millennium Tower Association. San Francisco DBI publishes the collection. This independent visualization implies no endorsement. Source PDFs, photos, City seals, third-party basemaps and resident information are excluded from the distribution. See [sources and reuse](docs/DATA.md#sources-and-reuse) and [bundled notices](public/licenses/).
