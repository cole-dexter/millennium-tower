import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import {
  ArrowDownToLine,
  ArrowUpRight,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clipboard,
  Search,
  X,
} from 'lucide-react'
import type { ReactNode } from 'react'
import {
  adjacent,
  displayDate,
  flagNotes,
  first,
  last,
  dayNumber,
  isStale,
  isoDay,
  linkTo,
  MAX_GAP,
  methodLabel,
  milestones,
  referenceLabel,
  validateDay,
  validPDF,
  valueText,
  yearOf,
} from './domain'
import type { Archive, Series, Settings, Sources, Unit, StudyKey } from './domain'
import type { StudyLayer } from './studyData'
import { ReportPanel, AnglePanel } from './Comparisons'
import type { Changes } from './reports'
import { studyDOI } from './angle'

export type Panel =
  'data' | 'method' | 'latest' | 'history' | 'share' | 'sources' | 'changes' | 'angle' | 'study'
const titles = {
  changes: 'What changed since the last report?',
  angle: 'Displacement equivalent at real scale',
  study: 'Compare the original study',
  data: 'Data table',
  method: 'Methodology',
  latest: 'Latest readings',
  history: 'Retrofit timeline',
  share: 'Share this view',
  sources: 'Source library',
}
const repo = 'https://github.com/cole-dexter/millennium-tower'

export interface PanelProps {
  workbook: StudyLayer[] | null
  setWorkbook: (layers: StudyLayer[] | null) => void
  studyChoice: StudyKey
  compareStudy: (key: StudyKey, day: number) => void
  summary: Changes
  name: Panel
  data: Archive
  sources: Sources | null
  s: Series
  settings: Settings
  close: () => void
  show: (name: Panel) => void
  jump: (id: string, day: number) => void
}

function Ext({ url, children }: { url: string; children: ReactNode }) {
  return (
    <a href={url} target="_blank" rel="noreferrer">
      {children}
      <ArrowUpRight size={14} />
    </a>
  )
}
function Downloads() {
  return (
    <div className="downloads">
      <a href="/data/observations.csv" download>
        <ArrowDownToLine size={15} />
        All readings · CSV
      </a>
      <a href="/data/observations.json" download>
        <ArrowDownToLine size={15} />
        JSON
      </a>
      <a href="/data/sources.json" download>
        <ArrowDownToLine size={15} />
        Sources
      </a>
    </div>
  )
}

function DataTable({ s, data, settings, jump }: PanelProps) {
  const [id, setId] = useState(s.id)
  const current = data.series.find((row) => row.id === id)!
  const [page, setPage] = useState(0)
  const [year, filter] = useState('')
  const [ascending, sort] = useState(false)
  const points = year
    ? current.points.filter((p) => yearOf(p.day) === Number(year))
    : [...current.points]
  if (!ascending) points.reverse()
  const size = 40,
    total = Math.ceil(points.length / size)
  const years = [...new Set(current.points.map((p) => yearOf(p.day)))].reverse()
  const roof = current.layer === 'roof'
  const unit = settings.unit
  return (
    <>
      <p>
        Each row is a day plotted by Slate. Select a date to open the observation. Dashes mark missing
        components. Downloads retain the source unit, inches.
      </p>
      <Downloads />
      <div className="table-filters">
        <select
          aria-label="Table series"
          value={id}
          onChange={(e) => {
            setId(e.target.value)
            filter('')
            setPage(0)
          }}
        >
          {(['roof', 'settlement'] as const).map((layer) => (
            <optgroup
              label={layer === 'roof' ? 'Roof displacement' : 'Foundation settlement'}
              key={layer}
            >
              {data.series
                .filter((row) => row.layer === layer)
                .map((row) => (
                  <option key={row.id} value={row.id}>
                    {layer === 'roof' ? 'Roof' : 'Mat'} · {methodLabel(row)} · {referenceLabel(row)}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
        <select
          aria-label="Filter by year"
          value={year}
          onChange={(e) => {
            filter(e.target.value)
            setPage(0)
          }}
        >
          <option value="">All years</option>
          {years.map((y) => (
            <option key={y}>{y}</option>
          ))}
        </select>
      </div>
      <p className="micro">
        {points.length.toLocaleString('en-US')} dates · {current.baseline} ·{' '}
        <Ext url={data.source.url + '#page=' + current.page}>Fig. {current.figure}</Ext>
        <br />
        {roof ? 'Positive east and north on project axes.' : 'Positive down.'} Approximate readings,
        chart allowance ±{valueText(current.error, unit, 2)} {unit}.
      </p>
      <div
        className="table-wrap"
        key={[id, year, page, ascending].join('-')}
        role="region"
        aria-label="Observation rows"
        tabIndex={0}
      >
        <table>
          <caption className="sr-only">{current.id} digitized readings</caption>
          <thead>
            <tr>
              <th aria-sort={ascending ? 'ascending' : 'descending'}>
                <button
                  onClick={() => {
                    sort(!ascending)
                    setPage(0)
                  }}
                >
                  Date {ascending ? '↑' : '↓'}
                </button>
              </th>
              <th>
                {roof ? 'East' : 'Down'} ({unit})
              </th>
              {roof && <th>North ({unit})</th>}
              <th>Quality</th>
            </tr>
          </thead>
          <tbody>
            {points.slice(page * size, (page + 1) * size).map((p) => (
              <tr key={p.day} data-active={settings.day === p.day && id === s.id}>
                <td>
                  <button onClick={() => jump(id, p.day)}>{isoDay(p.day)}</button>
                </td>
                <td>{valueText(p.a, unit, current.decimals, true)}</td>
                {roof && <td>{valueText(p.b, unit, current.decimals, true)}</td>}
                <td>
                  {p.flag ? (
                    <details>
                      <summary>Flagged</summary>
                      {flagNotes[p.flag]}
                    </details>
                  ) : (
                    '≈ Chart'
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {total > 1 && (
        <div className="pagination">
          <button disabled={page === 0} onClick={() => setPage(page - 1)}>
            <ChevronLeft size={14} />
            Previous
          </button>
          <span>
            Page {page + 1} of {total}
          </span>
          <button disabled={page === total - 1} onClick={() => setPage(page + 1)}>
            Next
            <ChevronRight size={14} />
          </button>
        </div>
      )}
    </>
  )
}

function Method({ data, show }: PanelProps) {
  const doc = data.source
  return (
    <>
      <p className="intro">
        This independent tracker follows two kinds of motion at 301 Mission Street. The building can
        settle vertically while its roof shifts horizontally.
      </p>
      <div className="callout">
        Periodic observations only. This project offers no safety assessment, prediction of future
        movement or advice about buying property.
      </div>
      <h3>Roof displacement</h3>
      <p>
        <strong>Prism survey</strong> uses exterior survey targets. <strong>Planar estimate</strong>{' '}
        infers roof displacement from a plane fitted to settlement markers. The two methods can disagree
        and are shown separately. The project’s north face is on Mission Street and its west face is on
        Fremont Street. Those labels do not establish geographic bearings.
      </p>
      <p>
        <Ext url={doc.url + '#page=10'}>Figure 05</Ext> uses a plumb reference. It makes no claim about
        how straight the tower was when built. <Ext url={doc.url + '#page=11'}>Figure 06</Ext> resets the
        planar series on May 10, 2021, and the prism series on May 13. A relative change cannot be read
        as a total displacement.
      </p>
      <p>
        Slate mentions satellite radar in its memo. The plotted legend identifies only prism and planar
        paths. The <button onClick={() => show('study')}>Stewart study</button> has a separate
        reconstruction of horizontal satellite components. ESA’s line-of-sight radar observations cannot
        substitute for horizontal components or absolute settlement.
      </p>
      <h3>Foundation settlement</h3>
      <p>
        <Ext url={doc.url + '#page=7'}>Figure 02</Ext> shows historical settlement on Slate’s datum. The
        black planar series represents the overall estimate. Individual level points can settle by
        different amounts. <Ext url={doc.url + '#page=8'}>Figure 03</Ext> measures each series from May
        10, 2021, before installation began. Positive values mean down. Plan colors rank available points
        from lower to higher values on the selected date.
      </p>
      <p>
        The earliest plotted path extends into 2006, before the B1 marker campaign. Only that section of
        SM-27 is available then. Its earlier instrument location is unknown, so the early readings appear
        only in the chart and table. LE-24 stops in 2020 and SM-32 in 2021. We use the dots on Figure 04
        only for schematic positions. Page 1 dates the contours to April 20 while the page 9 caption and
        page 3 say July 20, 2026.
      </p>
      <h3>How to read the model</h3>
      <p>
        The upright outline is a conceptual reference. A roof marker moves by the same-day project
        components times the displayed scale. Settlement has its own vertical scale. At 1× a movement of
        inches may be smaller than a screen pixel. The pin itself stays visible. An elevation projects
        onto just one horizontal axis. The cutaway compares schematic original piles with the completed
        upgrade. These layouts are fixed across survey dates. No installation sequence is inferred.
      </p>
      <p>
        The glass model uses an approximate 100 × 150 ft plan, a 605 ft structural reference and 58
        stories. Its roof, lights, surrounding blocks and cutaway are illustrative. We derive no tilt
        angle from architectural height. The equivalent angle uses{' '}
        <Ext url={studyDOI}>Stewart’s 185.0 m height</Ext> above the mat for a complete, unflagged prism
        offset from plumb. Survey continuity is unconfirmed. This cannot establish actual lean or
        structural deformation. The plot and numerical readout never change with magnification.
      </p>
      <h3>Reading the charts</h3>
      <p>
        Each value is digitized from an original PDF line vertex, using calendar-day positions and each
        axis’s own scale. Chart reading allowances are ±0.10 in for historical roof, ±0.05 in for
        relative roof and historical settlement, and ±0.01 in for relative settlement. They describe
        digitization only. Survey instrument accuracy is a separate issue. Dates resolve to the nearest
        plotted day. Metric values convert the rounded inch readings at 2.54 cm per inch.
      </p>
      <p>
        Playback visits plotted observations. At the end of a series, changing methods opens the last
        reading of the new series. Check its date. Faint dotted breaks mark gaps longer than {MAX_GAP}{' '}
        days, a display convention. Interpolation is an optional straight-line illustration between
        compatible points up to that distance apart. It never crosses a flagged endpoint, supplies a
        missing component or extends past the record.
      </p>
      <h3>What was reported</h3>
      <p>
        Slate marks the instrument reporting condition in <Ext url={doc.url + '#page=4'}>Table 01</Ext>.
        The monitoring plan includes both upper and lower criteria for sustained roof motion. These are
        reporting triggers, distinct from structural safety limits.
      </p>
      <p>
        For roof displacement from plumb sustained for more than three months, the checklist specifies
        west above 29 in or below 14 in, or north above 12 in or below 6 in. The separate settlement
        criterion covers planar average settlement above 0.25 in in a year, using the period defined in
        footnote 5. This tracker makes no trigger determination from digitized chart points.
      </p>
      <p>
        Data are reviewed against previous reports before publication. The repository includes a weekly
        discovery check. New or changed files await review. A snapshot over 120 days old gets an age
        notice here. That is our own display policy.
      </p>
      <div className="panel-actions">
        <button onClick={() => show('history')}>
          Retrofit and instrument notes <ArrowRight />
        </button>
        <button onClick={() => show('sources')}>
          Source library <ArrowRight />
        </button>
      </div>
    </>
  )
}

function History({ data, s, jump, sources }: PanelProps) {
  const report = (n: number) => sources?.reports.find((r) => r.number === n)?.url
  return (
    <>
      <p className="intro">
        The retrofit added 18 piles along the Mission and Fremont edges of the existing foundation. The
        permit calls for ten years of monitoring.
      </p>
      <p>
        The original 10 ft concrete mat sits on precast piles reaching dense sand. The City’s 2017 panel
        describes about 950 piles roughly 80 ft long. SGH summarizes the original design as 990 reaching
        90 ft below grade. The cutaway shows representative rows.
      </p>
      <p>
        Six Mission Street and twelve Fremont Street piles transfer load to bedrock. SGH describes
        500-ton piles. The reported design used 24 in piles drilled roughly 300 ft. Depths, widths and
        spacing here are schematic. <Ext url={data.source.url + '#page=5'}>Pile layout</Ext> ·{' '}
        <Ext url={data.source.url + '#page=18'}>Load cells</Ext>
      </p>
      <h3>Construction milestones</h3>
      <p>
        Dates from <Ext url={data.source.url + '#page=2'}>Report {data.source.number}, page 2</Ext>. Each
        link opens the closest available observation in this series.
      </p>
      <ol className="event-list">
        {milestones.map((m) => {
          const day = dayNumber(m.day)
          const before = adjacent(s, day + 1, -1),
            after = adjacent(s, day - 1, 1)
          const observation = Math.abs(day - before) <= Math.abs(after - day) ? before : after
          return (
            <li key={m.day}>
              <time>{displayDate(m.day)}</time>
              <strong>{m.label}</strong>
              <p>{m.text}</p>
              {day >= first(s) && day <= last(s) ? (
                <button onClick={() => jump(s.id, observation)}>
                  View {displayDate(observation)} <ArrowRight size={13} />
                </button>
              ) : (
                <span>Outside this series</span>
              )}
            </li>
          )
        })}
      </ol>
      <h3>Instrument notes</h3>
      <p>
        <strong>Prisms.</strong> The east–west series has two dates without north–south vertices, January
        15 and February 15, 2017. In January 2025 Guida found that prism N-M-02 had moved and applied an
        offset. It was returned on April 2 before the next cycle. We flag both survey windows and
        preserve the reported data. {report(137) && <Ext url={report(137)!}>Report 137</Ext>}{' '}
        {report(138) && <Ext url={report(138)!}>Report 138</Ext>}
      </p>
      <p>
        <strong>Other instruments.</strong> The Fremont extensometer restart on May 30, 2023 follows a
        May 16 break. SB-2 outages appear in Reports 137 and 139. EB-2 had been offline since August 9,
        2025 at Report 143. The basement logger was replaced and collection restarted on July 21, 2026.
        These instruments are separate from the roof and marker plots.
      </p>
      <p>
        <Ext url={data.source.url + '#page=1'}>Monitoring memo</Ext> ·{' '}
        <Ext url="https://www.sgh.com/project-story/millennium-tower/">SGH project account</Ext>
      </p>
    </>
  )
}

function latestValue(s: Series, unit: Unit) {
  const p = s.points.at(-1)!
  const fmt = (v: number | null) =>
    valueText(v === null ? null : Math.abs(v), unit, s.decimals) + ' ' + (v === null ? '' : unit)
  return s.layer === 'settlement'
    ? fmt(p.a) + (p.a ? (p.a > 0 ? ' down' : ' up') : '')
    : fmt(p.a) +
        ' ' +
        (p.a === null ? '' : p.a < 0 ? 'west' : 'east') +
        ' · ' +
        fmt(p.b) +
        ' ' +
        (p.b === null ? '' : p.b < 0 ? 'south' : 'north')
}
function Latest({ data, jump, settings, show }: PanelProps) {
  const rows = [
    'roof.prism.history',
    'roof.planar.history',
    'settlement.planar.history',
    'roof.prism.retrofit',
    'roof.planar.retrofit',
    'settlement.planar.retrofit',
  ].map((id) => data.series.find((s) => s.id === id)!)
  const source = data.source
  return (
    <>
      <p className="intro">
        Last reviewed survey dates by method. Roof directions follow the project grid. All values are
        approximate.
      </p>
      <div className="callout">
        {isStale(Math.max(...data.series.map(last)))
          ? 'The newest plotted reading is over 120 days old. '
          : ''}
        These reports don’t show present-day conditions. The City index was checked{' '}
        {displayDate(data.checked)}.
      </div>
      {data.latestListed > source.number && (
        <p>Report {data.latestListed} is listed but its measurements are not yet verified here.</p>
      )}
      {rows.map((s, i) => (
        <div key={s.id}>
          {i === 0 && <h3>Historical references</h3>}
          {i === 3 && <h3>Change since May 2021</h3>}
          <button className="summary-row" onClick={() => jump(s.id, last(s))}>
            <span>
              {s.layer === 'roof' ? 'Roof' : 'Foundation'} · {methodLabel(s)}
              <br />
              <strong>≈ {latestValue(s, settings.unit)}</strong>
            </span>
            <span>
              {displayDate(last(s))}
              <small>Fig. {s.figure}</small>
            </span>
            <ArrowRight size={15} />
          </button>
        </div>
      ))}
      <p>
        <Ext url={source.url + '#page=3'}>Report {source.number}</Ext> was issued{' '}
        {displayDate(source.issued)}. Its overall cutoff of {displayDate(source.asOf)} includes other
        instruments. Neither is the last roof or marker date.
      </p>
      <div className="panel-actions">
        <button onClick={() => show('changes')}>
          What changed since the last report? <ArrowRight />
        </button>
        <button onClick={() => show('method')}>
          How to interpret these readings <CircleHelp />
        </button>
      </div>
    </>
  )
}

function Library({ data, sources }: PanelProps) {
  const [query, setQuery] = useState('')
  const [verified, filter] = useState(false)
  if (!sources)
    return (
      <>
        <p role="status">Source index unavailable. The survey data and report links remain available.</p>
        <Ext url={data.source.url}>Report {data.source.number}</Ext>
      </>
    )
  const checked = sources.reports.filter((r) => r.sha256).length
  const filtered = sources.reports.filter(
    (r) =>
      (!verified || r.sha256) &&
      [String(r.number).padStart(3, '0'), r.issued ?? '', r.url.split('/').at(-1)!]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  )
  return (
    <>
      <p className="intro">
        Slate Geotechnical Consultants prepares monitoring reports for the Millennium Tower Association.
        San Francisco’s Department of Building Inspection publishes the collection.
      </p>
      <p>
        <Ext url={sources.index}>Official index</Ext> · Checked {displayDate(sources.checked)}. The
        archive lists {sources.reports.length} numbered reports and{' '}
        {sources.reports.reduce((a, r) => a + r.supplements.length, 0)} supplemental links. We retrieved
        and hashed {checked} numbered PDFs. The cumulative charts in Report {data.source.number} supply
        the tracker.
      </p>
      <p>
        City catalog dates, where available, can differ from the memo issue date. A PDF checksum
        identifies the exact copy retrieved. The{' '}
        <Ext url={repo + '/actions/workflows/discovery.yml'}>discovery log</Ext> records subsequent
        checks separately from this reviewed snapshot.
      </p>
      <Downloads />
      <h3>Monitoring reports</h3>
      <div className="search">
        <Search size={15} />
        <input
          placeholder="Report number or filename"
          aria-label="Search reports"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <label className="checkbox">
        <input type="checkbox" checked={verified} onChange={(e) => filter(e.target.checked)} />
        <span />
        Only retrieved PDFs
      </label>
      <div className="report-list" role="region" aria-label="Reports" tabIndex={0}>
        {!filtered.length && <p>No matching report.</p>}
        {filtered.map((r) => (
          <div className="report" key={r.number}>
            <div>
              <Ext url={r.url}>Report {r.number}</Ext>
              {r.supplements.map((url) => (
                <Ext url={url} key={url}>
                  Supplement
                </Ext>
              ))}
            </div>
            {r.issued ? (
              <details>
                <summary>{displayDate(r.issued)} · SHA-256</summary>
                <p>
                  Issued {displayDate(r.issued)}. Overall cutoff {displayDate(r.asOf!)}. Retrieved{' '}
                  {displayDate(r.retrieved!)}. {r.caution}
                </p>
                <code>{r.sha256}</code>
              </details>
            ) : (
              <span>
                {r.cityPublished ? 'City ' + displayDate(r.cityPublished) + ' · ' : ''}Listed only
              </span>
            )}
          </div>
        ))}
      </div>
      <h3>Context and research</h3>
      {sources.references.map((r) => (
        <div className="reference" key={r.key}>
          <Ext url={r.url}>{r.name}</Ext>
          <p>{r.use}</p>
        </div>
      ))}
      <p>
        Individual documents belong to their authors or publishers. This site links to originals and
        distributes factual observations and original illustrations only.{' '}
        <Ext url={repo}>Project on GitHub</Ext>
      </p>
    </>
  )
}

function Share({ settings }: PanelProps) {
  const [state, set] = useState<'copy' | 'copied' | 'manual'>('copy')
  const field = useRef<HTMLInputElement>(null)
  const url = new URL(linkTo(settings), window.location.href).href
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      set('copied')
    } catch {
      field.current?.focus()
      field.current?.select()
      set('manual')
    }
  }
  return (
    <>
      <p>The link preserves the date, series, units, camera preset, reference and display scale.</p>
      {settings.study && (
        <p>The study layer opens with public checkpoints. Private workbook rows stay in this tab.</p>
      )}
      <input
        ref={field}
        className="share-url"
        value={url}
        readOnly
        aria-label="Link to selected date"
        onFocus={(e) => e.target.select()}
      />
      <button className="copy" onClick={copy}>
        {state === 'copied' ? <Check size={16} /> : <Clipboard size={16} />}
        <span aria-live="polite">{state === 'copied' ? 'Link copied' : 'Copy link'}</span>
      </button>
      {state === 'manual' && (
        <p role="status">Copy the selected link using your device’s copy command.</p>
      )}
    </>
  )
}

const panels = {
  changes: ReportPanel,
  angle: AnglePanel,
  study: lazy(() =>
    import('./Study').catch(() => ({
      default: () => (
        <p role="alert">
          The study could not load. Reload to retry. The Slate archive remains available.
        </p>
      ),
    })),
  ),
  data: DataTable,
  latest: Latest,
  method: Method,
  history: History,
  sources: Library,
  share: Share,
}
export default function Panels(props: PanelProps) {
  const { name, show, close } = props
  const dialog = useRef<HTMLDialogElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const Content = panels[name]
  useEffect(() => {
    const root = dialog.current!
    root.showModal()
    return () => root.close()
  }, [])
  useEffect(() => {
    if (content.current) content.current.scrollTop = 0
  }, [name])
  return (
    <dialog
      ref={dialog}
      aria-labelledby="panel-title"
      className={name + '-panel'}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="dialog-shell">
        <header>
          <h2 id="panel-title">{titles[name]}</h2>
          <button aria-label="Close dialog" onClick={close}>
            <X size={21} />
          </button>
        </header>
        {name !== 'share' && (
          <nav aria-label="Explore the archive">
            {(['latest', 'data', 'changes', 'study', 'history', 'method', 'sources'] as const).map(
              (key) => (
                <button
                  key={key}
                  aria-current={key === name ? 'page' : undefined}
                  onClick={() => show(key)}
                >
                  {key === 'study'
                    ? 'Study'
                    : key === 'changes'
                      ? 'Changes'
                      : key === 'history'
                        ? 'Retrofit'
                        : key === 'sources'
                          ? 'Sources'
                          : key === 'latest'
                            ? 'Latest'
                            : titles[key]}
                </button>
              ),
            )}
          </nav>
        )}
        <div className="dialog-content" ref={content}>
          <Suspense fallback={<p role="status">Loading comparison…</p>}>
            <Content {...props} />
          </Suspense>
        </div>
      </div>
    </dialog>
  )
}

export function parseSources(raw: unknown, archive: Archive): Sources {
  const s = raw as Sources
  if (
    s.index !==
      'https://www.sf.gov/resource--2022--monitoring-reports-about-millennium-tower-retrofit' ||
    s.checked !== archive.checked ||
    s.reports.length !== archive.latestListed ||
    !s.reports.some(
      (r) =>
        r.sha256 === archive.source.sha256 &&
        r.number === archive.source.number &&
        r.url === archive.source.url &&
        r.issued === archive.source.issued &&
        r.asOf === archive.source.asOf,
    ) ||
    s.reports.some(
      (r, i) =>
        r.number !== archive.latestListed - i ||
        (r.cityPublished !== undefined && !validateDay(r.cityPublished)) ||
        !validPDF(r.url) ||
        r.supplements.some(
          (s) => !/^https:\/\/(www\.)?sf\.gov\/sites\/default\/files\/[\w./%()-]+\.pdf$/.test(s),
        ) ||
        (r.sha256
          ? !/^[a-f0-9]{64}$/.test(r.sha256) ||
            !validateDay(r.retrieved) ||
            !validateDay(r.issued) ||
            !validateDay(r.asOf) ||
            r.retrieved > s.checked ||
            r.issued > r.retrieved ||
            r.asOf > r.issued
          : Boolean(r.asOf || r.issued)),
    ) ||
    s.references.some(
      (r) =>
        !/^https:\/\/[^\s]+$/.test(r.url) || typeof r.use !== 'string' || typeof r.name !== 'string',
    )
  )
    throw new Error('Unexpected source metadata.')
  return s
}
