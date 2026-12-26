import { ArrowRight, ArrowUpRight, ChartNoAxesCombined, ChevronRight } from 'lucide-react'
import { dayNumber, displayDate, read, valueText } from './domain'
import type { Unit } from './domain'
import type { PanelProps } from './Panels'
import { historicalHeightM, prismEquivalent, streetHeightM, studyDOI } from './angle'
import { headline, movement } from './reports'
import type { Changes, Endpoint } from './reports'

function shortDate(iso: string) {
  return displayDate(iso).split(',')[0]
}

export function ChangeBanner({
  summary,
  unit,
  open,
  waiting,
}: {
  summary: Changes
  unit: Unit
  open: () => void
  waiting: boolean
}) {
  const { previous, current, rows, verified } = summary
  const days = rows
    .slice(0, 3)
    .flatMap(({ result: r }) => (r.status === 'comparable' ? [r.before.day, r.after.day] : []))
    .sort()
  const from = days[0] ?? previous.issued,
    to = days.at(-1) ?? current.issued
  const year = (d: string) => d.slice(0, 4)
  const span = year(from) === year(to) ? year(to) : year(from) + '–' + year(to)
  const month = (d: string) => displayDate(d).split(' ')[0]
  const mobileSpan =
    year(from) !== year(to)
      ? span
      : (month(from) === month(to) ? month(to) : month(from) + '–' + month(to)) + ' ' + year(to)
  return (
    <button className="report-banner" onClick={open} aria-haspopup="dialog" data-testid="report-banner">
      <span className="banner-title">
        <ChartNoAxesCombined size={18} />
        <span>
          <span>What changed since the last report?</span>
          {verified && (
            <>
              <small className="banner-report">
                Reports {previous.number} → {current.number} · {span}
                {summary.pending ? ' · Review pending' : summary.stale ? ' · Over 120 days old' : ''}
              </small>
              <small className="banner-period">{summary.pending ? 'Review pending' : mobileSpan}</small>
            </>
          )}
        </span>
      </span>
      {verified ? (
        rows.slice(0, 3).map(({ id, short, label, result }) => (
          <span key={id} className="banner-reading">
            <span>
              <span className="wide-label">{label}</span>
              <span className="short-label">{short}</span>
              {result.status === 'comparable' && (
                <small>
                  {year(result.before.day) === year(result.after.day)
                    ? shortDate(result.before.day)
                    : displayDate(result.before.day)}{' '}
                  →{' '}
                  {year(result.before.day) === year(result.after.day)
                    ? shortDate(result.after.day)
                    : displayDate(result.after.day)}
                </small>
              )}
            </span>
            <strong>{headline(result, unit)}</strong>
          </span>
        ))
      ) : (
        <span className="banner-unavailable">
          {waiting ? 'Checking report sources…' : 'Comparison unavailable · View sources'}
        </span>
      )}
      <ChevronRight size={17} />
    </button>
  )
}

function RowSource({ source, entry }: { source: Changes['current']; entry: Endpoint }) {
  return (
    <a href={source.url + '#page=' + entry.page} target="_blank" rel="noreferrer">
      {source.number} · Fig. {entry.figure} <ArrowUpRight size={12} />
    </a>
  )
}

export function ReportPanel({ summary, settings, jump, show, data }: PanelProps) {
  const { rows, verified, previous: a, current: b, stale, pending } = summary
  const { unit } = settings
  if (!verified)
    return (
      <>
        <p className="intro">
          The two accepted snapshots could not be matched to the source index. No movement is inferred.
        </p>
        <div className="panel-actions">
          <button onClick={() => show('sources')}>
            Review sources <ArrowRight />
          </button>
        </div>
      </>
    )
  const historical = rows[3].result
  const relative = rows[2].result
  return (
    <>
      <p className="intro">
        Report {a.number} ({displayDate(a.issued)}) to Report {b.number} ({displayDate(b.issued)}).
      </p>
      <p>
        Each interval uses the actual sample dates below. Roof directions follow the project grid. All
        readings are approximate.
      </p>
      {(stale || pending) && (
        <div className="report-notice">
          {stale && 'These surveys are over 120 days old. '}
          {pending && 'A newer listing awaits review. '}
          Collection checked {displayDate(data.checked)}.
        </div>
      )}
      {rows.slice(0, 3).map(({ label, id, result }) => {
        if (result.status !== 'comparable')
          return (
            <section key={id} className="report-row">
              <h3>{label}</h3>
              <p>{result.status}. No difference calculated.</p>
            </section>
          )
        const { before, after, changes } = result
        const decimals = after.decimals
        return (
          <section key={id} className="report-row">
            <h3>
              {label} <strong>{headline(result, unit)}</strong>
            </h3>
            <div className="report-dates">
              <button onClick={() => jump(id, dayNumber(before.day))}>{displayDate(before.day)}</button>
              <ArrowRight size={13} />
              <button onClick={() => jump(id, dayNumber(after.day))}>{displayDate(after.day)}</button>
              <span>
                {after.columns[0] === 'down' ? 'From ' + displayDate(after.baseline) : 'From plumb'}
              </span>
            </div>
            {changes.map((d, i) => (
              <div className="change-axis" key={d.axis}>
                <span>{d.axis === 'east' ? 'East +' : d.axis === 'north' ? 'North +' : 'Down +'}</span>
                <span>
                  {valueText(before.values[i], unit, decimals, true)} →{' '}
                  {valueText(after.values[i], unit, decimals, true)} {unit}
                </span>
                <span>
                  {d.delta !== 0 && '≈ '}
                  {movement(d, unit, decimals)}
                  {!d.resolved && <em>Within chart allowance</em>}
                </span>
              </div>
            ))}
            <div className="report-proof">
              <RowSource source={a} entry={before} />
              <RowSource source={b} entry={after} />
              <span>
                Change allowance ±{valueText(changes[0].allowance, unit, 2)} {unit}
              </span>
            </div>
          </section>
        )
      })}
      {historical.status === 'comparable' &&
        relative.status === 'comparable' &&
        historical.before.day === relative.before.day &&
        historical.after.day === relative.after.day &&
        historical.before.values[0] === historical.after.values[0] && (
          <p className="rounding-note">
            Both historical estimates round to{' '}
            {valueText(historical.after.values[0], unit, historical.after.decimals)} {unit} on Figure 02.
            This does not establish zero movement. Figure 03 shows the smaller change on a finer scale.{' '}
            <RowSource source={a} entry={historical.before} />
            {' · '}
            <RowSource source={b} entry={historical.after} />
          </p>
        )}
      <p className="micro">
        Each allowance adds the two chart-reading allowances. It describes digitization only. It cannot
        establish survey accuracy, a trend or building safety.
      </p>
    </>
  )
}

export function AnglePanel({ s, settings, data, sources }: PanelProps) {
  const map = sources?.reports.find((r) => r.number === 143)
  const restoration = sources?.reports.find((r) => r.number === 138)
  const sample = read(s, settings.day, settings.illustrate)
  const value = prismEquivalent(s, sample)
  if (!value)
    return (
      <p>
        Angle unavailable. Select a complete, unflagged exterior prism survey from a plumb reference.
      </p>
    )
  const { unit, roofScale } = settings
  const horizontal = value.offsetMm / (unit === 'in' ? 25.4 : 10)
  return (
    <>
      <div className="angle-value">
        <span>≈ {value.degrees.toFixed(3)}°</span>
        <p>
          Displacement equivalent
          <br />
          {displayDate(sample.day)} · Prism survey
        </p>
      </div>
      <p className="intro">
        <strong>Actual lean is unverified.</strong> This is the angle a straight line would make with
        vertical if this roof offset spanned the study’s {historicalHeightM.toFixed(1)} m survey height.
      </p>
      <div className="angle-pair">
        {[1, roofScale].map((scale, i) => {
          const dx = (116 * value.offsetMm * scale) / (historicalHeightM * 1000)
          return (
            <div key={i}>
              <strong>
                {scale}× · {i === 0 ? 'Real scale' : 'Selected display'}
              </strong>
              <svg
                viewBox="0 0 180 144"
                role="img"
                aria-label={scale + ' times horizontal displacement at fixed height'}
              >
                <path d="M36 130H144 M36 14H144" stroke="#35495d" />
                <path d="M80 130V14" stroke="#c6d6e5" strokeDasharray="3 3" />
                <path
                  d={'M80 130L' + (80 + dx) + ' 14'}
                  stroke="#79edd1"
                  strokeWidth="1.5"
                  data-testid={'angle-line-' + i}
                />
                <circle cx={80 + dx} cy="14" r="3.2" fill="#79edd1" />
                <circle cx="80" cy="130" r="2.5" fill="#c6d6e5" />
              </svg>
              <span>
                {i === 0
                  ? '≈ ' + horizontal.toFixed(1) + ' ' + unit + ' horizontal'
                  : scale === 1
                    ? 'No magnification'
                    : 'Only the offset is magnified'}
              </span>
            </div>
          )
        })}
      </div>
      <p className="micro">
        Both guides use the same vertical scale. The 1× offset can be less than one pixel. Markers are
        enlarged for visibility. The guides show geometry only. They do not model structural deformation.
      </p>
      <h3>Why this is an equivalent angle</h3>
      <p>
        <a href={studyDOI} target="_blank" rel="noreferrer">
          Stewart et al. (2023), pp. 10–11 <ArrowUpRight size={13} />
        </a>{' '}
        use a top prism {historicalHeightM.toFixed(1)} m above the mat ({streetHeightM.toFixed(1)} m
        above street level). Their historical reconstruction uses January 2017 surveys.
      </p>
      <p>
        <a href={data.source.url + '#page=' + s.page} target="_blank" rel="noreferrer">
          Slate Figure {s.figure} <ArrowUpRight size={13} />
        </a>{' '}
        reports offsets from a plumb reference.{' '}
        {map && (
          <>
            <a href={map.url + '#page=6'} target="_blank" rel="noreferrer">
              Report 143’s prism map
            </a>{' '}
            shows multiple targets without heights.{' '}
          </>
        )}
        {restoration && (
          <>
            <a href={restoration.url + '#page=1'} target="_blank" rel="noreferrer">
              Report 138
            </a>{' '}
            records a prism restoration in 2025.{' '}
          </>
        )}
        We could not verify continuity of the same targets, survey height and reference adjustments. The
        tower model’s architectural dimensions never enter this calculation.
      </p>
      <p className="formula">
        θ = atan2(√(east² + north²), {historicalHeightM.toFixed(1)} m)
        <br />
        Both components use the same survey date and convert to metres before calculation. The display
        scale has no effect.
      </p>
    </>
  )
}
