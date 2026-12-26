# Reading the archive

[Tracker](../README.md) · [Observation CSV](../public/data/observations.csv) · [Source manifest](../public/data/sources.json) · [Update procedure](UPDATING.md)

## Scope and dates

The [Department of Building Inspection collection](https://www.sf.gov/resource--2022--monitoring-reports-about-millennium-tower-retrofit) listed 001 through 143 on **December 26, 2026**. The manifest preserves every main link, its City document ID, the available City catalog dates and 58 supplemental links from the descriptions. It records size, page count, retrieval date, SHA-256, memo date and stated cutoff only for the 13 numbered PDFs we actually retrieved. Those reports were 001, 020, 090, 113, 126, 134 and 137–143. A listing alone does not verify file contents.

The data come from Slate Geotechnical Consultants’ cumulative figures in [301 Mission Retrofit Monitoring Report 143](https://media.api.sf.gov/documents/07.27.2026_Monitoring_Report_143.pdf#page=1), independently obtained from the City. No news article supplied an observation. The verified PDF was 49,747,169 bytes, 20 pages, with SHA-256 `02e96b31e6ddde262285f205c852cfb37a12fba4bd4ff8d5a5a0c97a22bd7b32`. Its URL can change in place. The hash specifies which version was read.

The memo is dated July 27, 2026. Its July 23 cutoff includes piezometers, extensometers and pile loads. The latest roof prism point is **July 21** and the latest planar estimate and settlement readings are **July 20**. The last source check describes the reviewed snapshot. Subsequent checks in CI cannot silently move those dates. No claim is made about later movements or unlisted documents.

| Method and reference | First plotted day | Last plotted day | Series-days | Intervals over 45 days |
| --- | --- | --- | ---: | ---: |
| Roof, exterior prisms, plumb | 2016-12-15 | 2026-07-21 | 1,197 | 8 |
| Roof, planar estimate, plumb | 2009-05-11 | 2026-07-20 | 352 | 41 |
| Foundation, planar average, historical | 2009-05-11 | 2026-07-20 | 352 | 41 |
| Roof, prisms, May change | 2021-05-13 | 2026-07-21 | 984 | 8 |
| Roof, planar estimate, May change | 2021-05-10 | 2026-07-20 | 180 | 8 |
| Foundation, planar average, May change | 2021-05-10 | 2026-07-20 | 180 | 8 |

The 61 individual-marker series add 31 historical and 30 May-reference paths. All 67 series together have 18,684 series-days, 21,395 non-null measured components and 1,306 distinct calendar days. A component can recur in figures with different references. Counting components does not count independent survey campaigns.

## What a number means

**Horizontal roof displacement.** [Figure 05, p. 10](https://media.api.sf.gov/documents/07.27.2026_Monitoring_Report_143.pdf#page=10) gives project east and north as positive. West and south are negative. The reference is plumb according to [Table 01, footnote 6](https://media.api.sf.gov/documents/07.27.2026_Monitoring_Report_143.pdf#page=4). That conceptual vertical does not certify the original constructed geometry. Survey prisms track external targets. A separate planar estimate infers roof movement from a plane fitted to settlement measurements. A disagreement between methods is preserved.

**Relative horizontal change.** [Figure 06, p. 11](https://media.api.sf.gov/documents/07.27.2026_Monitoring_Report_143.pdf#page=11) resets each method at its own first reading. The planar baseline is May 10, 2021. The prism baseline is May 13, 2021, as explained on page 1. Both series start at zero on their own date. These curves cover construction and subsequent monitoring. They cannot be interpreted as change since construction finished.

**Vertical settlement.** [Figure 02, p. 7](https://media.api.sf.gov/documents/07.27.2026_Monitoring_Report_143.pdf#page=7) contains the historical marker paths and the published planar average. A positive number is down. We preserve the figure’s datum. The first planar value already includes earlier movement. The historical average, one marker and a difference between two markers are distinct quantities. [Figure 03, p. 8](https://media.api.sf.gov/documents/07.27.2026_Monitoring_Report_143.pdf#page=8) shows change at each marker and the planar estimate from May 10, 2021. Colors on the plan rescale to the selected date’s available minimum and maximum. They show spatial variation without fitting new contours or making comparisons across different dates.

**Satellite observations.** The memo mentions InSAR in connection with Figure 05. The visible key and extracted paths distinguish four prism and planar components. No separable satellite trace with a verified reference and geometry was identified there. [ESA’s 2016 Sentinel-1 example](https://www.esa.int/media/millennium-tower-sinking) describes radar line-of-sight motion. A single line-of-sight series cannot be treated as vertical settlement or horizontal roof displacement. It stays out of these curves.

## Extraction and precision

No source table of the plotted time series was found in the reviewed report. The values are **digitized approximations**. The [raw CSV](../data/raw/143-vertices.csv) contains numerical path vertices, separate from the [release JSON](../public/data/observations.json). It contains no report graphics, page images or text corpus. The [review record](../data/reviews/143.json) ties the raw CSV to the PDF hash, panel layout, calendar calibration, signed units, totals and independent visual spot checks.

1. Render the panels and inspect dates, tick labels, units, axes and legends. PDF points here use PyMuPDF’s top-left origin. Each reviewed plot is 648 points wide on an unrotated 792 × 612 point page.
2. Match ordered connected straight-line paths. Roof colors and the legend identify prism east, prism north, planar east and planar north. Marker colors repeat. Validate ordered legend names, the complete stroke sequence including repeated colors and the number of paths. Exclude the black trend extension on Figure 03. The LE-24 legend entry has no corresponding relative path.
3. Convert each vertex to a date with `start + round((x − x0) × calendarDays / 648)`. The span starts January 1 of the listed year and ends January 1, 2028. Leap days count. Reject a date-coordinate residual greater than 0.01 day. This detects calibration drift, without implying intraday measurement resolution.
4. Convert to inches with `(y − y0) / pointsPerInch`. The sign of the denominator handles the downward page axis. Figure 05 needs separate horizontal origins and vertical scales for its two panels.

| Figure | Component | Start year | x0 (pt) | y0 (pt) | pt/in | Vertices in figure | Display allowance |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 02 | Settlement | 2006 | 87.9539 | 52.0631 | 18 | 10,550 | ±0.05 in |
| 03 | Relative settlement | 2021 | 87.9539 | 52.0631 | 132 | 5,421 | ±0.01 in |
| 05 | E–W | 2006 | 87.9539 | 193.095 | −9.0675 | 3,096 combined | ±0.10 in |
| 05 | N–S | 2006 | 87.9380 | 162.2231 | −8.64 | included above | ±0.10 in |
| 06 | Both roof axes | 2021 | 87.9539 | 201.12 | −26.4 | 2,328 | ±0.05 in |

The allowances are editorial chart-reading and rounding allowances. They do not quantify instrument error, scatter in the fitted plane or survey reliability. Historical settlement and both roof figures round to tenths of an inch. Relative settlement rounds to hundredths. The extra decimal places in raw coordinates describe PDF geometry only. Metric display multiplies released inches by exactly 2.54. The separately recorded tolerances of the 22 visual checks allow for visual resolution and overlap. They do not establish calibrated confidence intervals.

Each May-reference path was checked against the same method and component on its own historical panel. The raw difference from its baseline agreed within 0.001 in for 7,749 components. This is an internal consistency check between two representations of the same information. Each released value still comes from its own panel.

The same extraction, with the earlier captions, checked all 125,466 overlapping component occurrences in Reports 137 through 142. Every date and source path was represented in 143 within 0.001 in. These repeated observations check continuity, independently of the 22 visual checks. They are excluded from the release count. See [verification](VERIFICATION.md).

## Flags, gaps and measurements outside the app

- `early-history` marks 22 vertices between September 20, 2006 and February 12, 2009 on the later SM-27 chart path. The memo dates the first B1 settlement markers to April 2009. The earlier physical instrument is unconfirmed. Those numbers remain available without a spatial pin.
- `incomplete-pair` marks January 15 and February 15, 2017. Only east–west prism vertices are present. No north–south value or two-component vector is supplied.
- LE-24 ends October 1, 2020, before the May baseline. SM-32 ends September 27, 2021. The latest plan has 29 available markers. Points labeled on a drawing without a corresponding series are excluded.
- `adjusted-prism` marks the January 2025 cycle through January 24. [Report 137](https://media.api.sf.gov/documents/20250218_Monitoring_Report_137.pdf#page=1) describes Guida’s offset for a moved N-M-02 prism. `restored-prism` covers April 2–22, after its return on April 2 as recorded in [Report 138](https://media.api.sf.gov/documents/20250502_Monitoring_Report_138_ELn8p0i.pdf#page=1). The displayed chart readings already reflect Slate’s published handling. No additional correction was applied.
- Other outages are context only. The Fremont extensometer series resumed May 30, 2023 following a May 16 break. Reports 137 and [139](https://media.api.sf.gov/documents/07.25.2025_Monitoring_Report_139_s7AZm2d.pdf#page=1) record SB-2 issues from December 5, 2024 and July 16, 2025 respectively. Report 143 describes EB-2 as offline since August 9, 2025 and the basement logger as replaced and restarted July 21, 2026. Those systems are separate from these marker and roof surveys.

The chart uses elapsed calendar time. Playback normally visits known survey dates and skips gaps. A dotted guide and gray strip indicate intervals over 45 days. Some are regular reporting intervals. Absence of a plotted vertex does not establish an outage. In **Interpolate** mode a straight-line illustration is allowed only within one compatible series across at most 45 days, with both endpoints complete and unflagged. Missing components stay missing, including on actual survey dates. No values extend beyond the observed interval. Interpolations are excluded from the exports.

A request outside the selected record is clamped to its first or last date. Selecting another method from the latest date opens that method’s latest date. Otherwise the selected date is retained within its range and can explicitly show no observation. The “over 120 days” notice is a display policy, independent of the City’s reporting requirements.

## Model and retrofit

The [City's structural review, p. 4](https://media.api.sf.gov/documents/301MissionSeismicSafetyStudyCommittee2017-08-24PublicNotice_U01CaEu.pdf#page=4) summarizes a 58-story, 605 ft structure. [STRUCTURE](https://www.structuremag.org/article/stabilizing-san-franciscos-leaning-tower/) describes the approximately 100 × 150 ft plan and 10 ft mat. The model uses this structural height only for the illustration. Other published architectural heights and the height of the roof survey targets may differ. There is no independently verified vertical lever arm for these measurements. No tilt angle, resultant magnitude, floor displacement, safety rating or prediction is calculated.

The façades, street grid, surrounding volumes, roof details, lights and foundation profiles are original schematic geometry. [Figure 01B](https://media.api.sf.gov/documents/07.27.2026_Monitoring_Report_143.pdf#page=6) informs the diagonal massing. The drawing conventions place Mission on project north and Fremont on project west. A surveyed transformation to geographic bearings was not established. The orientation indicator follows the project axes only.

The [marker map](../data/markers.json) records approximate dot centers on a 1,353 × 1,750 rendering of [Figure 04](https://media.api.sf.gov/documents/07.27.2026_Monitoring_Report_143.pdf#page=9). The crop scales to a schematic 104 × 152 ft mat. Page 1 calls the contour date April 20, 2026, while the figure caption and page 3 say July 20. We use the plan only to locate dots and obtain the actual values separately from Figures 02 and 03. [Report 020, p. 5](https://media.api.sf.gov/documents/20210915_Monitoring_Report_020.pdf#page=5) informs the approximate mat dimensions. The City name and figure number indicate 020 while the subject line says 019. None of its readings enter the time series.

In [model coordinates](../src/model/math.ts), world units are feet, +x is east, +y is up and +z is south. A same-day roof pair draws from `(0, 605, 0)` to `(east × scale / 12, 605, −north × scale / 12)`. A settlement point uses `(x, 0, z)` to `(x, −down × scale / 12, z)`. The planar average pin sits at the schematic center. The two scale controls are independent. The datum and reference model stay fixed within a given camera setting. Elevations suppress the out-of-plane component. The browser projects the WebGL geometry and annotation with one orthographic camera definition. Pin radii and label sizes stay legible even at 1×.

The City review describes approximately 950 original precast piles around 80 ft long. [SGH's account](https://www.sgh.com/project-story/millennium-tower/) describes 990 reaching 90 ft below grade. These sources use different descriptions and counts. The cutaway uses a representative set of short piles under a 10 ft mat. It separates six Mission and twelve Fremont piles, following the [instrument map](https://media.api.sf.gov/documents/07.27.2026_Monitoring_Report_143.pdf#page=5) and [load-cell figure](https://media.api.sf.gov/documents/07.27.2026_Monitoring_Report_143.pdf#page=18). SGH records 18 installed 500-ton piles and ten years of permit monitoring. [ENR's construction account](https://www.enr.com/articles/61679-project-of-the-year-finalist-norcal-best-specialty-construction-301-mission-perimeter-pile-upgrade) describes a 24-inch design drilled about 300 ft to rock. Depths, rock bands, spacing and widths are diagrammatic. Both comparison layouts remain available across all dates.

[The report’s milestone list](https://media.api.sf.gov/documents/07.27.2026_Monitoring_Report_143.pdf#page=2) gives construction start on May 12, 2021, staged transfers January 23–27, June 10–14 and June 15–19, 2023, and substantial completion August 3, 2023. The chart marks stage starts. The history panel links to the nearest available observation, showing its actual date. A nearby date does not demonstrate causation.

[Table 01, p. 4](https://media.api.sf.gov/documents/07.27.2026_Monitoring_Report_143.pdf#page=4) describes reporting conditions including persistence and annual-rate rules. Both high and low roof displacement conditions appear in that checklist. Reporting criteria are distinct from structural safety limits. Only the source can establish what was reported. This tracker makes no independent trigger determination.

## File formats

| File | Interpretation |
| --- | --- |
| [Source manifest](../public/data/sources.json) | Index URL, HTML hash, snapshot date, numbered documents, supplemental links, known PDF checksums and contextual references. `cityPublished` is optional City metadata. `retrieved`, `issued` and `asOf` describe a retrieved PDF. |
| [Review record](../data/reviews/143.json) | Report hash, raw CSV hash, review state, panel definitions, counts and spot-check tuples `[figure, label, day, expectedInches, toleranceInches]`. |
| [Raw CSV](../data/raw/143-vertices.csv) | One PDF vertex per row with report, figure, drawing path index, assigned label, vertex ordinal and PDF point coordinates. |
| [Normalized JSON](../public/data/observations.json) | Version 1. The archive supplies units, precision, quality and source once. Each series defines method, marker, reference, baseline, columns, page, figure, decimals and allowance. Roof rows are `[date, east, north, flag]`. Vertical rows are `[date, down, flag]`. A missing component is `null`. Dates are ISO calendar days, labels are on project axes and all values are inches. |
| [Normalized CSV](../public/data/observations.csv) | One non-null component per row. Includes measurement and issue dates, source hash and page link, series, marker, method, reference, axis and positive direction, signed inches, quality, precision, allowance and flags. No row represents an unobserved component. |

## Sources and reuse

The [reference register](../data/references.json) records the scope of each source. Bibliographic metadata was checked against Crossref. The scientific publications supply context and are separate from the monitoring data.

- Stewart, Wagner, Murphy, Butkovich, Largent, Nouri, Curran, Maffioli and Egan (2023). [Foundation Settlement and Tilt of Millennium Tower in San Francisco, California](https://doi.org/10.1061/JGGEFK.GTENG-10244). *Journal of Geotechnical and Geoenvironmental Engineering* 149(6), 05023002.
- [Ye Lu's discussion](https://doi.org/10.1061/JGGEFK.GTENG-12078) and [Yong Tan's discussion](https://doi.org/10.1061/JGGEFK.GTENG-12088) (2024), 150(10), 07024014 and 07024015.
- Stewart et al. (2024). [Closure to the case history](https://doi.org/10.1061/JGGEFK.GTENG-12839). *Journal of Geotechnical and Geoenvironmental Engineering* 150(10), 07024016.
- [University of Otago seminar abstract](https://www.otago.ac.nz/news/events/foundation-settlement-and-tilt-of-the-millennium-tower-in-san-francisco%2C-california) and [University of California record](https://escholarship.org/uc/item/45x3x28x).

The publisher or author retains rights to each source document. This repository links to those documents and distributes extracted factual readings, provenance and original diagrams. It does not redistribute the PDFs, text corpus, artwork or resident information. Cite the named report, figure, observation date, reference state and approximate digitization when reusing observations. No blanket license to the source publications is implied.

The app bundles Inter and IBM Plex Mono under the SIL Open Font License, React, React DOM, Scheduler and Three.js under MIT terms and Lucide icons with their applicable notices. [License copies](../public/licenses/) ship with both builds. PyMuPDF is a separately installed local extraction tool under its own terms. It is absent from the browser and the static output.
