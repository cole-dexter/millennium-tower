import { useMemo, useRef, useState } from 'react'
import { ArrowUpRight, ArrowRight, ChevronLeft, ChevronRight, FileUp, X } from 'lucide-react'
import type { PanelProps } from './Panels'
import type { Unit, Series } from './domain'
import { displayDate, dayNumber, first, last, read, studyTargets, valueText, yearOf } from './domain'
import { checkpoints, isRoof, isStudyKey, labels, overlap, studyKeys, studyText } from './studyData'
import type { StudyLayer, StudyPoint } from './studyData'
import study from '../data/study.json'
import { equivalentAngle, historicalHeightM } from './angle'
import './study.css'

const lastMonth = dayNumber('2020-07-31')
const mmToInches = (mm: number | null) => (mm === null ? null : mm / 25.4)
const inches = (p: StudyPoint) => ({ a: mmToInches(p.a), b: mmToInches(p.b) })
function when(p: StudyPoint) {
  return p.day === null ? 'Final study pair · day unavailable' : displayDate(p.day)
}

function Graphic({
  layer,
  selected,
  series,
  unit,
  show,
}: {
  layer: StudyLayer
  selected: StudyPoint
  series?: Series
  unit: Unit
  show: boolean
}) {
  const roof = isRoof(layer.id)
  const scopeEnd = layer.id === 'satellite' ? dayNumber('2017-03-01') : lastMonth
  const begin = dayNumber(roof ? '2009-05-10' : study.figure10.first)
  const official = (series?.points ?? []).filter((p) => p.day >= begin && p.day <= scopeEnd)
  const points = layer.points.map((p) => ({ day: p.day, ...inches(p) }))
  const values = [...points, ...official].filter((p) => p.a !== null && (!roof || p.b !== null))
  const a = values.map((p) => p.a!)
  const b = values.map((p) => p.b!)
  const left = 56,
    right = 565,
    top = 36,
    bottom = 244
  // Horizontal diagrams have equal x/y scales. Settlement uses calendar time.
  const x0 = roof ? Math.min(-19, ...a) - 1 : begin,
    x1 = roof ? Math.max(4, ...a) + 1 : lastMonth
  const low = roof ? Math.min(-1, ...b) - 0.5 : Math.min(0, ...a)
  const high = roof ? Math.max(8, ...b) + 0.8 : Math.max(18, ...a) + 1
  const step = Math.min((bottom - top) / (high - low), (right - left) / (x1 - x0))
  const x = (v: number) => (left + right) / 2 + (v - (x0 + x1) / 2) * step
  const y = (v: number) =>
    roof
      ? (top + bottom) / 2 - (v - (low + high) / 2) * step
      : top + ((v - low) * (bottom - top)) / (high - low)
  const coords = (p: StudyPoint) =>
    p.a === null || (roof ? p.b === null : p.day === null)
      ? null
      : ([x(roof ? p.a : p.day!), y(roof ? p.b! : p.a)] as const)
  const active = coords({ ...inches(selected), day: selected.day })
  const sameDate = official.find((p) => p.day === selected.day)
  const match = sameDate && coords(sameDate)
  const xticks = roof
    ? [-20, -15, -10, -5, 0, 5]
    : [2007, 2010, 2013, 2016, 2019].map((year) => dayNumber(year + '-01-01'))
  const yticks = roof ? [0, 3, 6, 9] : [0, 4, 8, 12, 16, 20]
  const labels = (n: number) => valueText(n, unit, unit === 'cm' && n !== 0 ? 1 : 0)
  const dots = (ps: StudyPoint[]) =>
    ps
      .flatMap((p) => {
        const pos = coords(p)
        return pos ? ['M' + pos[0].toFixed(2) + ' ' + pos[1].toFixed(2) + 'h.01'] : []
      })
      .join(' ')
  return (
    <svg
      className="study-plot"
      viewBox="0 0 604 284"
      role="img"
      aria-label={
        layer.label +
        ' · ' +
        (roof ? 'project plan, east right and north up' : 'settlement by date, positive down') +
        '. ' +
        when(selected) +
        '. ' +
        studyText(inches(selected), roof, unit)
      }
    >
      <text x={left} y="22">
        {roof ? 'Project north ↑' : 'Down ↓'} ({unit})
      </text>
      <text x={right} y="22" textAnchor="end">
        {roof ? 'Project east → (' + unit + ')' : 'Observation year'}
      </text>
      {xticks
        .filter((t) => x(t) >= left - 5 && x(t) <= right + 5)
        .map((t) => (
          <g key={t}>
            <line x1={x(t)} x2={x(t)} y1={top} y2={bottom} stroke={t === 0 ? '#5c7b90' : '#263748'} />
            <text x={x(t)} y={bottom + 22} textAnchor="middle">
              {roof ? labels(t) : yearOf(t)}
            </text>
          </g>
        ))}
      {yticks
        .filter((t) => y(t) >= top - 6 && y(t) <= bottom + 6)
        .map((t) => (
          <g key={t}>
            <line y1={y(t)} y2={y(t)} x1={left} x2={right} stroke={t === 0 ? '#5c7b90' : '#263748'} />
            <text x={left - 9} y={y(t) + 4} textAnchor="end">
              {labels(t)}
            </text>
          </g>
        ))}
      {show && (
        <path
          data-testid="context-dots"
          d={dots(official)}
          stroke="#65d7c5"
          strokeWidth="4"
          strokeLinecap="round"
          opacity=".65"
        />
      )}
      {show && match && (
        <circle
          data-testid="context-match"
          cx={match[0]}
          cy={match[1]}
          r="11"
          fill="none"
          stroke="#65d7c5"
          strokeWidth="2"
        />
      )}
      <path d={dots(points)} stroke="#d5b7ff" strokeWidth="5" strokeLinecap="round" />
      {active && (
        <g stroke="#d8baff">
          <line
            x1={roof ? x(0) : active[0]}
            y1={y(0)}
            x2={active[0]}
            y2={active[1]}
            strokeDasharray="4 4"
            strokeWidth="1.5"
          />
          <path
            d={`M${active[0]} ${active[1] - 8}l8 8 -8 8 -8 -8Z`}
            fill="#c59cff"
            stroke="#f1e7ff"
            strokeWidth="2"
          />
        </g>
      )}
    </svg>
  )
}

function StudyTable({
  layer,
  index,
  select,
}: {
  layer: StudyLayer
  index: number
  select: (i: number) => void
}) {
  const roof = isRoof(layer.id)
  const [expanded, expand] = useState(false)
  const mm = (v: number | null) =>
    v === null ? '—' : (v > 0 ? '+' : '') + v.toFixed(3).replace('-', '−')
  return (
    <details className="study-source study-rows" onToggle={(e) => expand(e.currentTarget.open)}>
      <summary>
        Study values in millimetres · {layer.points.length} {layer.points.length === 1 ? 'row' : 'rows'}
      </summary>
      <p>
        The table shows stored values rounded to 0.001 mm. These digits do not describe measurement
        accuracy. A dash means no reading.
      </p>
      {expanded && (
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Study values">
          <table aria-label={layer.label + ' in millimetres'}>
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">{roof ? 'East +' : 'Down +'}</th>
                {roof && <th scope="col">North +</th>}
              </tr>
            </thead>
            <tbody>
              {layer.points.map((point, j) => (
                <tr key={point.day ?? 'last'} data-active={index === j}>
                  <td>
                    {point.day === null ? (
                      'Day unavailable'
                    ) : (
                      <button aria-pressed={index === j} onClick={() => select(j)}>
                        {when(point)}
                      </button>
                    )}
                  </td>
                  <td>{mm(point.a)}</td>
                  {roof && <td>{mm(point.b)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </details>
  )
}

function Checks({
  layer,
  data,
  result,
  index,
  select,
}: {
  layer: StudyLayer
  data: PanelProps['data']
  result: ReturnType<typeof overlap>
  index: number
  select: (index: number) => void
}) {
  const key = layer.id
  if (!isStudyKey(key) || key === 'satellite') return null
  const previous = study.review[key]
  const check = result ?? previous
  if (!check.compared)
    return (
      <p className="study-audit">No same-day components to compare with Report {data.source.number}.</p>
    )
  const different = layer.points.flatMap((p, i) =>
    p.day !== null && result?.outside.has(p.day) ? [i] : [],
  )
  const next = different.find((i) => i > index) ?? different[0]
  const max = 'maxIn' in check && typeof check.maxIn === 'number' ? check.maxIn : 0
  return (
    <p
      className="study-audit"
      data-compared={check.compared}
      data-within={check.within}
      data-max-in={max.toFixed(3)}
    >
      <strong>
        {check.within} of {check.compared}
      </strong>{' '}
      overlapping {key === 'settlement' ? 'values' : 'components'} agree within{' '}
      {study.review.toleranceIn} in with Report {result ? data.source.number : study.review.report}.
      {check.compared > check.within && (
        <>
          {' '}
          <strong>{check.compared - check.within} differ</strong>
          {max > 0 && <>, by up to {max.toFixed(3)} in</>}. The study uses a historical reconstruction.
          The reports may differ in reference adjustments or revisions. Neither source explains this
          discrepancy.
        </>
      )}{' '}
      {result ? 'Calculated locally.' : 'Study workbook review.'} This tolerance compares sources. It
      cannot establish instrument accuracy.
      {next !== undefined && (
        <>
          {' '}
          <button onClick={() => select(next)}>
            Next differing date <ArrowRight size={13} />
          </button>
        </>
      )}
    </p>
  )
}

export default function Study({
  data,
  settings,
  workbook,
  setWorkbook,
  compareStudy,
  studyChoice,
  jump,
}: PanelProps) {
  const [chosen, setChosen] = useState<string>(studyChoice)
  const layers = workbook ?? checkpoints
  const layer = layers.find((l) => l.id === chosen) ?? layers[0]
  const { id, points } = layer
  const audit = useMemo(() => (workbook ? overlap(layer, data) : null), [workbook, layer, data])
  const measurement = useRef<HTMLDivElement>(null)
  const coreHistory = data.series.find((s) => s.id === 'settlement.SM-27.history')
  const [index, setIndex] = useState<number | null>(null)
  const current = points.findIndex((p) => p.day === settings.day)
  const i = Math.min(index ?? (current >= 0 ? current : points.length - 1), points.length - 1)
  const p = points[i]
  const [show, toggle] = useState(true)
  const [pending, busy] = useState(false)
  const [error, fail] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const roof = isRoof(id)
  const target = isStudyKey(id) ? studyTargets[id] : null
  const series = data.series.find((s) => s.id === target)
  const { unit } = settings
  const matched = series && id !== 'satellite' && p.day !== null ? read(series, p.day) : undefined
  const historicalAngle =
    id === 'prism' && p.a !== null && p.b !== null ? equivalentAngle(p.a, p.b) : null
  const canPin =
    series &&
    p.day !== null &&
    p.day >= first(series) &&
    p.day <= last(series) &&
    (p.a !== null || p.b !== null)
  const markers = layers.filter((l) => !isStudyKey(l.id))
  const choose = (id: string) => {
    setChosen(id)
    setIndex(null)
  }
  async function load(file: File) {
    busy(true)
    fail('')
    try {
      const { openStudy } = await import('./studyReader')
      const next = await openStudy(file)
      setWorkbook(next)
      setIndex(null)
    } catch (err) {
      fail(
        err instanceof Error && /^(This file|Choose the original|The study archive)/.test(err.message)
          ? err.message
          : 'The workbook could not be verified. No readings were changed.',
      )
    } finally {
      busy(false)
    }
  }
  return (
    <>
      <div className="study-top">
        <span>Stewart et al. · 2006–2020</span>
        <a href={study.paper} target="_blank" rel="noreferrer">
          Original paper <ArrowUpRight size={13} />
        </a>
      </div>
      <div role="group" aria-label="Study series" className="study-tabs segmented">
        {studyKeys.map((key) => (
          <button
            key={key}
            aria-pressed={id === key || (key === 'settlement' && !roof)}
            onClick={() => choose(key)}
          >
            {labels[key]}
          </button>
        ))}
      </div>
      {!roof && markers.length > 0 && (
        <label className="study-markers">
          Measurement
          <select value={id} onChange={(e) => choose(e.target.value)}>
            <option value="settlement">Planar average</option>
            {markers.map((m) => (
              <option value={m.id} key={m.id}>
                {m.label} · {m.source}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="study-measure" ref={measurement} tabIndex={-1}>
        <div>
          <span>{when(p)}</span>
          <strong>{studyText(inches(p), roof, unit)}</strong>
        </div>
        {canPin && (
          <button
            onClick={() => {
              if (isStudyKey(id) && p.day !== null) compareStudy(id, p.day)
            }}
          >
            View on tower <ArrowRight size={14} />
          </button>
        )}
      </div>
      <div className="study-legend">
        <span>
          <i />
          Stewart · {layer.label}
        </span>
        {series && (
          <button aria-pressed={show} onClick={() => toggle(!show)}>
            <i />
            Slate · {series.method === 'prism' ? 'prism' : 'planar'} context
          </button>
        )}
      </div>
      <Graphic layer={layer} selected={p} series={series} unit={unit} show={show} />
      {points.length > 1 && (
        <div className="study-slider">
          <button aria-label="Earlier study sample" onClick={() => setIndex(i - 1)} disabled={!i}>
            <ChevronLeft size={18} />
          </button>
          <input
            aria-label="Study sample"
            type="range"
            min={0}
            max={points.length - 1}
            value={i}
            aria-valuetext={when(p)}
            onChange={(e) => setIndex(Number(e.target.value))}
          />
          <button
            aria-label="Later study sample"
            onClick={() => setIndex(i + 1)}
            disabled={i === points.length - 1}
          >
            <ChevronRight size={18} />
          </button>
          <span>
            {i + 1} / {points.length}
          </span>
        </div>
      )}
      <p className="study-caption">
        {workbook
          ? 'Local workbook · ' + points.length + ' dated rows.'
          : points.length === 1
            ? 'One study checkpoint.'
            : 'Two study checkpoints.'}{' '}
        {layer.source}. {p.day === null ? 'Exact survey day requires the workbook. ' : ''}
        {series && show && <>Teal points span the study period. </>}
        {matched &&
          (matched.kind === 'observed' ? (
            <>Slate on this date ≈ {studyText(matched, roof, unit)}. </>
          ) : (
            'No same-day Slate observation. '
          ))}
        {p.day !== null && audit?.outside.has(p.day) && (
          <strong>Outside the {study.review.toleranceIn} in comparison tolerance. </strong>
        )}
        {historicalAngle && (
          <>
            Historical angle equivalent ≈ {historicalAngle.degrees.toFixed(3)}° at{' '}
            {historicalHeightM.toFixed(1)} m.
          </>
        )}
      </p>
      <StudyTable layer={layer} index={i} select={setIndex} />
      <div className="study-file">
        {workbook ? (
          <>
            <p>
              <strong>Verified workbook in this tab</strong>
              <br />
              Local only. Closing the tab clears the file data.
            </p>
            <button
              onClick={() => {
                choose('satellite')
                setWorkbook(null)
                fail('')
              }}
            >
              <X size={15} />
              Remove file
            </button>
          </>
        ) : (
          <>
            <p>
              <strong>Explore the full series</strong>
              <br />
              Open the{' '}
              <a href={study.supplement} target="_blank" rel="noreferrer">
                ASCE ZIP <ArrowUpRight size={12} />
              </a>{' '}
              or its workbook here. Files stay in this tab.
            </p>
            <input
              type="file"
              hidden
              ref={file}
              accept=".zip,.xlsx"
              aria-label="Original ASCE file"
              onChange={(e) => {
                const selected = e.target.files?.[0]
                if (selected) void load(selected)
                e.target.value = ''
              }}
            />
            <button onClick={() => file.current?.click()} disabled={pending}>
              <FileUp size={15} />
              {pending ? 'Checking…' : 'Open file'}
            </button>
          </>
        )}
      </div>
      {error && (
        <p className="study-failure" role="alert">
          {error}
        </p>
      )}
      <p className="study-method">
        {id === 'satellite' && (
          <>
            The study reports 254 satellite pairs from May 10, 2009 to Mar 1, 2017. These project east
            and north offsets use processed InSAR and a January 2017 survey anchor. They are distinct
            from radar line of sight and vertical settlement. Slate has no separately keyed satellite
            series.
          </>
        )}
        {id === 'prism' && (
          <>
            The exterior survey has 171 dates and 169 complete pairs. Stewart used the top prism{' '}
            {historicalHeightM.toFixed(1)} m above the foundation mat. That height and reference have not
            been verified for current surveys.
          </>
        )}
        {id === 'planar' && (
          <>
            The study lists 166 dates and 165 complete planar roof pairs. It uses changes in mat slope
            tied to the January 2017 survey. Slate’s reported series stays separate.
          </>
        )}
        {!roof && (
          <>
            The study includes 187 survey dates from Sep 20, 2006 to Jul 9, 2020. The 165 planar averages
            start on May 11, 2009. Its earlier core-wall record was linked to SM-27. Earlier readings are
            not measurements of that later basement marker. Positive settlement is down.{' '}
            {coreHistory && coreHistory.points[0].flag === 'early-history' && (
              <button onClick={() => jump(coreHistory.id, first(coreHistory))}>
                See Slate’s early record <ArrowRight size={14} />
              </button>
            )}
          </>
        )}
      </p>
      <Checks
        layer={layer}
        data={data}
        result={audit}
        index={i}
        select={(index) => {
          setIndex(index)
          measurement.current?.focus()
        }}
      />
      <details className="study-source">
        <summary>Sources, assumptions and file checks</summary>
        <p>
          {study.citation} Figures 10, 12 and 13. The January 2017 alignment reconstructs earlier
          movements. Raw satellite changes were relative to May 2009. No new reference offsets are added
          here.
        </p>
        <p>
          Project axes, millimetres converted at 25.4 mm per inch. Only components with a shared
          observation date form a plotted pair. Missing readings stay missing. The overlay never changes
          the official data.
        </p>
        <p>
          Paper licensed{' '}
          <a href={study.articleLicense} target="_blank" rel="noreferrer">
            CC BY 4.0
          </a>
          . The workbook’s redistribution terms are unconfirmed. The tracker includes selected factual
          checkpoints and comparison counts. Full rows require the original supplement.
        </p>
        <p>
          SHA-256 · ZIP <code>{study.zipSha256}</code>
          <br />
          {study.workbook} <code>{study.workbookSha256}</code>
        </p>
      </details>
    </>
  )
}
