# Comparing the Stewart study with Slate

[Study view](screenshots/study.jpg) · [Satellite overlay](screenshots/comparison.jpg) · [Planar comparison](screenshots/planar-review.jpg) · [Real-scale guide](screenshots/angle.jpg) · [Provenance and checksums](../data/study.json)

## What is available

Open **Compare study** in the explorer, **Study** in the archive, or **Satellite InSAR · Stewart study** under Method. Purple diamonds show the original study. Teal dots provide a separately switchable view of the Slate series during the study period. Satellite has no equivalent series in the released Slate dataset. The optional teal points in that view are explicitly planar context.

The public build has five factual checkpoints from the project's independent workbook review. These comprise one dated satellite pair, two dated average settlements and the last complete exterior and planar roof pairs. The review supplied no exact days for those two final roof pairs. They appear in the study plan only. They never receive a date from a different instrument.

**The full study is an optional local import.** The publisher's article landing page and ZIP returned HTTP 403 challenges in this build environment on December 26, 2026. No access controls were bypassed. The file digests, column assignments, counts, endpoints and aggregate comparison below came from the independent project review. The original binary was unavailable for a second end-to-end run here. CI exercises the whole file-picker path with an isolated synthetic Office XML fixture. No fixture measurements enter the distributed app. The production build rejects that fixture.

## Paper and rights

Jonathan P. Stewart, Nathaniel Wagner, Debra Murphy, Jeremy Butkovich, Micaela Largent, Hamid Nouri, Hannah Curran, Darcie Maffioli and John A. Egan (2023). [Foundation Settlement and Tilt of Millennium Tower in San Francisco, California](https://doi.org/10.1061/JGGEFK.GTENG-10244). *Journal of Geotechnical and Geoenvironmental Engineering* 149(6), 05023002. See pp. 8–11, Figures 10, 12 and 13 and Eqs. 1–2. See also the [UC record](https://escholarship.org/uc/item/45x3x28x) and the authors’ [2024 closure](https://doi.org/10.1061/JGGEFK.GTENG-12839).

The article carries a [Creative Commons Attribution 4.0 notice](https://creativecommons.org/licenses/by/4.0/). This implementation summarizes its method, converts units and creates original plots. No endorsement is implied. The [publisher's open access policy](https://ascelibrary.org/author-center/open-access) addresses article content. We could not establish the separate workbook's redistribution terms or any third-party data grants. The [ASCE Library terms](https://ascelibrary.org/terms-and-conditions) address licensed materials, including supplements. The project does not assume that a publicly reachable download licenses redistribution of the entire data compilation.

Neither the [ASCE supplement](https://ascelibrary.org/doi/suppl/10.1061/JGGEFK.GTENG-10244/suppl_file/supplemental_materials_jggefk.gteng-10244_stewart.zip) nor a bulk transcription is bundled or mirrored. Only selected facts, attribution, links, file checks and the review statistics ship. Obtain the original from ASCE if your access allows. Do not commit it, rehost its contents or automate around an access challenge. Verify specific permissions and third-party credits before any broader publication.

## How the records relate

| Workbook sheet and cells from row 10 | Meaning | Reviewed coverage |
| --- | --- | --- |
| `Fig10` A, B–BJ | Observation dates and individual settlement records | 187 dated rows from Sep 20, 2006 through Jul 9, 2020. Missing cells stay empty. A recognizable SM or LE heading is retained along with the source column. |
| `Fig10` A, BK | Planar average, positive down | 165 values from May 11, 2009 (194.158 mm) through Jul 9, 2020 (400.604 mm). Earlier dates have no planar average. |
| `Fig12,13` A–C | Exterior survey, project east then north | 171 dates and 169 paired dates. Last complete pair −414.417, +170.408 mm. |
| `Fig12,13` E–G | Roof estimate from changes in mat slope | 166 dates and 165 paired dates. Last complete pair −409.643, +178.669 mm. |
| `Fig12,13` I–K | Processed satellite horizontal offsets | 254 pairs from May 10, 2009 to Mar 1, 2017. Last pair −315.179, +154.883 mm. |

These digits identify workbook values for reproducibility. They do not specify survey accuracy. Calendar days use UTC date arithmetic and Excel's date system. Each roof method has its own date column. Only two components on the same row form a vector. Negative east means project west. Negative north means project south. One inch equals 25.4 mm. The independent study table retains signed millimetres while the display follows the inches or centimetres setting.

The study connects an early core-wall series to SM-27. A pre-2009 point is not a survey of the later basement marker. The planar average comes from a fitted plane with exclusions described in the paper. It is not a simple mean of all marker columns. Only the planar average and compatible roof time series can be pinned to the tower. Individual study marks remain in the study inspector.

The paper uses a January 2017 external survey as its reference for reconstructing earlier roof offsets. It relates changes in foundation slope to changes in tower inclination. The processed radar horizontal changes were relative to May 2009. The comparison uses the authors’ published project-axis components with their existing reference adjustments. It applies no additional offset, geographic rotation, line-of-sight conversion or vertical interpretation. [ESA's line-of-sight example](https://www.esa.int/media/millennium-tower-sinking) remains separate.

**View on tower** uses a hollow diamond and the same display multiplier as the official pin. The timeline adds exact study dates inside the selected Slate series’ time span. No extrapolation extends the Slate axis. The May 10, 2009 satellite start is one day before the Slate planar series and remains available in the local study view. A study-only date has empty Slate metrics and no Slate vector. Interpolation is disabled while comparing. Switching the reference or selecting a different method clears an incompatible overlay. A shared link preserves the selected date and named layer only. Another browser needs its own file for rows outside the public checkpoints.

## Independent cross-check against Report 143

Exact calendar-day joins use like methods and individual nonmissing components of the **historical** Slate series. For each overlap, compare the absolute difference between the worksheet millimetres divided by 25.4 and the released signed inches. The project used a 0.11 in comparison tolerance. This is a diagnostic threshold, independent of the source's accuracy and of the chart allowances used between official reports.

| Comparison | Within 0.11 in | Outside | Largest recorded difference |
| --- | ---: | ---: | ---: |
| Planar settlement | 165 / 165 | 0 | — |
| Exterior survey | 340 / 340 | 0 | — |
| Planar roof components | 251 / 328 | 77 | 0.863 in |

The historical slope reconstruction, initial reference offsets, underlying marker selection and subsequent revisions all matter when comparing publications. The evidence does not identify which, if any, accounts for the 77 differences. Neither dataset is shifted to force agreement. Counts are anchored to [Report 143, Figure 05](https://media.api.sf.gov/documents/07.27.2026_Monitoring_Report_143.pdf#page=10) and [Figure 02](https://media.api.sf.gov/documents/07.27.2026_Monitoring_Report_143.pdf#page=7) by PDF digest. An imported file recomputes overlaps with the installed release. **Next differing date** visits dates exceeding the tolerance without editing an observation.

## Angle interpretation

The original paper identifies the highest survey prism at **185.0 m above the mat** and **180.4 m above street**. [Slate's report memo](https://media.api.sf.gov/documents/07.27.2026_Monitoring_Report_143.pdf#page=1) describes exterior prisms, [Table 01 note 6](https://media.api.sf.gov/documents/07.27.2026_Monitoring_Report_143.pdf#page=4) identifies the plumb reference and [Figure 01B](https://media.api.sf.gov/documents/07.27.2026_Monitoring_Report_143.pdf#page=6) is a schematic of multiple targets without surveyed elevations. [Report 138, p. 1](https://media.api.sf.gov/documents/20250502_Monitoring_Report_138_ELn8p0i.pdf#page=1) records restoration of N-M-02 in April 2025. These records do not establish continuous use of the same upper and lower targets, effective height, original reference offsets and adjustments in Figure 05. **Present actual lean is unverified.**

For a complete, unflagged exterior prism observation from plumb, the app answers a narrower question. What angle from vertical would a straight line make if this horizontal offset spanned the study's historical mat-to-prism height?

```text
d = hypot(project east in inches, project north in inches) × 0.0254 metres
θ = atan2(d, 185.0 metres) × 180 / π
```

The July 21, 2026 pair (−26.3, +11.0 in) gives an approximate **0.224° displacement equivalent**. The study's last exterior pair gives about **0.139°**. These are derived geometric comparisons. The 1× and selected guides keep vertical scale fixed and magnify only the horizontal separation. The schematic tower’s height, zoom, perspective and exaggeration do not enter the calculation. Relative changes, estimates from other methods, illustrated dates, gaps and flagged observations have no angle readout.

## Reproduce locally

1. Obtain an authorized, unmodified copy from the [publisher](https://ascelibrary.org/doi/10.1061/JGGEFK.GTENG-10244) and keep it outside the checkout. Do not save over it with a spreadsheet editor.
2. In **Compare study**, choose **Open file** and select the ZIP or `GTENG-10244 Data.xlsx`. The [reader](../src/studyReader.ts) checks the file's SHA-256 before any archive processing. For a ZIP it checks the extracted workbook a second time. It reads cached worksheet cells, never executes formulas or macros and never visits workbook links.
3. Inspect each method, expand the source-unit table, check missing readings and verify the date and unit conventions against the source. **Remove file** or reload to discard the local rows. Contents are held in tab memory. They never enter the official CSV, JSON, share link or persistent browser storage.
4. For a repeatable local audit after installing the project dependencies and Chromium, run the commands below. The audit loads the built app on loopback, blocks external and non-GET requests and prints counts and digests only. A hash mismatch, invalid schema, changed comparison edition or mismatching recorded result stops verification. No command fetches the supplement or promotes data.

```sh
npm run build
npm run study:review -- "/path/to/GTENG-10244 Data.xlsx"
# Alternatively supply the original ZIP as the single file argument.
```

| Source | Expected SHA-256 |
| --- | --- |
| ASCE ZIP | `9af25ac3bade049d8b47f1ef9406ad27892b58f49f67386164b99c2d67ec9eb5` |
| GTENG-10244 Data.xlsx | `71126a759356b2f3fecf796996b45e3d65572400d67261e58b7cc2023bde1a1b` |

A publisher revision requires a new source and rights review, independent row checks, new file hashes and corresponding tests. Leave prior review counts tied to their own paper and PDF versions. A failed import leaves the existing comparison and official measurements intact.
