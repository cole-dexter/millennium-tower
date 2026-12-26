import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ArrowUpRight,
  Info,
  Building2,
  Layers,
  MapPin,
  CalendarClock,
  CircleDashed,
  ChartSpline,
} from 'lucide-react'
import { prismEquivalent } from './angle'
import {
  angleLabel,
  displayDate,
  flagNotes,
  last,
  methodLabel,
  nearest,
  referenceDetail,
  valueText,
} from './domain'
import type { Archive, Sample, Series, Settings, Unit } from './domain'
import type { ReactNode } from 'react'

function Field({
  title,
  value,
  children,
  onChange,
}: {
  title: string
  value: string
  children: ReactNode
  onChange: (id: string) => void
}) {
  return (
    <label className="field">
      <span>{title}</span>
      <select value={value} aria-label={title} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
      <ChevronDown size={15} />
    </label>
  )
}

function Metric({
  axis,
  v,
  s,
  unit,
}: {
  axis: 'x' | 'y' | 'z'
  v: number | null
  s: Series
  unit: Unit
}) {
  const label =
    axis === 'z' ? (v === null || v === 0 ? 'Vertical' : v > 0 ? 'Down' : 'Up') : angleLabel(axis, v)
  const Icon =
    v === null || v === 0
      ? CircleDashed
      : axis === 'x'
        ? v < 0
          ? ArrowLeft
          : ArrowRight
        : axis === 'z'
          ? v < 0
            ? ArrowUp
            : ArrowDown
          : v < 0
            ? ArrowDown
            : ArrowUp
  return (
    <div className={'metric metric-' + axis} data-testid={'metric-' + axis}>
      <div className="metric-label">
        <Icon size={17} strokeWidth={2.2} />
        {label}
      </div>
      <div className="metric-number">
        {valueText(v === null ? null : Math.abs(v), unit, s.decimals)}
        {v !== null && <span>{unit}</span>}
      </div>
    </div>
  )
}

interface Props {
  data: Archive
  s: Series
  value: Sample
  settings: Settings
  select: (id: string) => void
  patch: (p: Partial<Settings>) => void
  latest: () => void
  method: () => void
  history: () => void
  angle: () => void
  study: (satellite?: boolean) => void
}

export default function Readout({
  data,
  s,
  value,
  settings,
  select,
  patch,
  latest,
  method,
  history,
  angle,
  study,
}: Props) {
  const roof = s.layer === 'roof',
    retro = s.reference === 'retrofit'
  const source = data.source
  const { unit } = settings
  const equivalent = prismEquivalent(s, value)
  const onMethod = (id: string) =>
    id === 'study' ? study(true) : select([s.layer, id, s.reference].join('.'))
  const switchLayer = (isRoof: boolean) => {
    if (isRoof === roof) return
    select(isRoof ? 'roof.prism.' + s.reference : 'settlement.planar.' + s.reference)
  }
  const swapRef = (id: string) => select([s.layer, s.marker ?? s.method, id].join('.'))
  const noAnchor = s.marker === 'LE-24'
  return (
    <aside className="readout" aria-label="Selected measurement">
      <div className="place">
        <MapPin size={13} />
        301 Mission St <i /> San Francisco, CA
      </div>
      <h1>Millennium Tower</h1>
      <div className="layer-tabs segmented" role="group" aria-label="Measurement layer">
        <button onClick={() => switchLayer(true)} aria-pressed={roof}>
          <Building2 size={16} />
          Roof deflection
        </button>
        <button onClick={() => switchLayer(false)} aria-pressed={!roof}>
          <Layers size={16} />
          Settlement
        </button>
      </div>
      <div className="results">
        <div className="measurement-heading">
          <button className="measurement-type" onClick={method} title="How to read this measurement">
            {roof
              ? referenceDetail(s)
              : s.marker
                ? s.marker + ' · ' + (retro ? 'Since May 10, 2021' : 'Historical settlement')
                : retro
                  ? 'Planar change since May 10, 2021'
                  : 'Average foundation settlement'}{' '}
            <Info size={14} />
          </button>
          <button
            className="compact-date"
            onClick={latest}
            aria-label={displayDate(value.day) + ', view latest readings'}
          >
            <CalendarClock size={14} />
            {displayDate(value.day)}
          </button>
        </div>
        <div className={'metrics ' + (value.kind === 'illustrated' ? 'illustrated' : '')}>
          <Metric axis={roof ? 'x' : 'z'} v={value.a} s={s} unit={unit} />
          {roof && <Metric axis="y" v={value.b} s={s} unit={unit} />}
          {!roof && (
            <div className="foundation-description">
              {s.marker ? 'One level point on the mat' : 'Planar fit of settlement markers'}
              <button onClick={() => patch({ view: 'plan' })}>
                Marker plan <ArrowUpRight size={13} />
              </button>
            </div>
          )}
        </div>
        <div className="source-line">
          <span>
            {value.kind === 'observed'
              ? '≈ Digitized'
              : value.kind === 'illustrated'
                ? 'Interpolated illustration'
                : 'No observation'}
          </span>
          <i />
          <a href={source.url + '#page=' + s.page} target="_blank" rel="noreferrer">
            Report {source.number} · Fig. {s.figure} <ArrowUpRight size={14} />
          </a>
        </div>
        {equivalent && (
          <button className="angle-control" onClick={angle} aria-haspopup="dialog">
            <strong>≈ {equivalent.degrees.toFixed(3)}° equivalent</strong>
            <span>Actual lean unverified</span>
            <Info size={13} />
          </button>
        )}
      </div>
      <div className="fields">
        <Field title={roof ? 'Method' : 'Measure'} value={s.marker ?? s.method} onChange={onMethod}>
          {roof ? (
            <>
              <option value="prism">Prism survey</option>
              <option value="planar">Planar estimate</option>
              <option value="study">Satellite InSAR · Stewart study</option>
            </>
          ) : (
            <>
              <option value="planar">Planar average</option>
              <optgroup label="Individual settlement markers">
                {data.series
                  .filter((item) => item.marker && item.reference === s.reference)
                  .map((item) => (
                    <option key={item.id} value={item.marker!}>
                      {methodLabel(item)}
                      {last(item) <
                      last(data.series.find((p) => p.id === 'settlement.planar.' + s.reference)!)
                        ? ' · ended'
                        : ''}
                    </option>
                  ))}
              </optgroup>
            </>
          )}
        </Field>
        <Field title="Reference" value={s.reference} onChange={swapRef}>
          <option value="history">{roof ? 'Plumb' : 'Historical'}</option>
          <option value="retrofit" disabled={noAnchor}>
            {noAnchor ? 'No May baseline' : 'May 2021'}
          </option>
        </Field>
      </div>
      <div className="annotation">
        {value.kind === 'unavailable' ? (
          <span className="caution">
            {settings.study ? 'No Slate reading on this date.' : 'No reading on this date.'}{' '}
            <button onClick={() => patch({ day: nearest(s.points, value.day) })}>
              Go to closest survey
            </button>
          </span>
        ) : value.kind === 'illustrated' ? (
          <span className="caution">
            Between observations · {value.gap} days apart. No survey on this date.
          </span>
        ) : value.flag ? (
          <button className="caution" onClick={history}>
            {flagNotes[value.flag]}
          </button>
        ) : !roof &&
          s.marker &&
          last(s) < last(data.series.find((p) => p.id === 'settlement.planar.' + s.reference)!) ? (
          <span>Series ends {displayDate(last(s))}. No later values reported.</span>
        ) : roof ? (
          <span>Project directions. Only the roof marker moves. The tower is a fixed reference.</span>
        ) : (
          <span>
            {settings.view === 'plan'
              ? 'Positive down. Colors compare markers on this date.'
              : settings.cutaway
                ? settings.referenceOnly
                  ? 'Original pile layout, shown schematically.'
                  : 'Positive down. Completed retrofit shown at all dates.'
                : 'Positive down. Only the settlement pin moves.'}{' '}
            <button onClick={history}>See retrofit</button>
          </span>
        )}
      </div>
      <div className="readout-links">
        <button className="latest-link" onClick={latest}>
          <CalendarClock size={16} />
          Latest readings <ArrowUpRight size={14} />
        </button>
        <button className="study-link" onClick={() => study()} aria-haspopup="dialog">
          <ChartSpline size={16} /> Compare study
        </button>
      </div>
    </aside>
  )
}
