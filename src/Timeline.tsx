import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import {
  Play,
  Pause,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  ChevronsRight,
  ChartNoAxesCombined,
  Flag,
} from 'lucide-react'
import {
  adjacent,
  clamp,
  converted,
  dayNumber,
  displayDate,
  first,
  isoDay,
  last,
  MAX_GAP,
  milestones,
  nearest,
  read,
  valueText,
  yearOf,
} from './domain'
import type { Series, Sample, Settings, Unit } from './domain'
import { studyReading, studyText } from './studyData'
import type { StudyLayer } from './studyData'

const aColor = '#6be5c4',
  bColor = '#ffb479'
const xFor = (s: Series, d: number) => (d - first(s)) / (last(s) - first(s))
export function studyStops(s: Series, overlay?: StudyLayer): Series {
  if (!overlay) return s
  const points = new Map(s.points.map((p) => [p.day, p]))
  for (const p of overlay.points) {
    if (
      p.day === null ||
      p.day < first(s) ||
      p.day > last(s) ||
      points.has(p.day) ||
      (p.a === null && p.b === null)
    )
      continue
    points.set(p.day, { day: p.day, a: null, b: null, flag: '' })
  }
  return { ...s, points: [...points.values()].sort((a, b) => a.day - b.day) }
}
export function scales(s: Series, unit: Unit, overlay?: StudyLayer) {
  const nums = s.points
    .flatMap((p) => [p.a, p.b])
    .filter((v): v is number => v !== null)
    .map((v) => converted(v, unit))
  for (const p of overlay?.points ?? []) {
    if (p.day === null || p.day < first(s) || p.day > last(s)) continue
    for (const mm of [p.a, p.b]) if (mm !== null) nums.push(converted(mm / 25.4, unit))
  }
  const low = Math.min(...nums, 0),
    high = Math.max(...nums, 0)
  const step =
    [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 20, 25, 40, 50].find(
      (t) => Math.ceil(high / t) - Math.floor(low / t) <= 4,
    ) ?? 100
  const min = Math.floor(low / step) * step,
    max = Math.max(min + step, Math.ceil(high / step) * step)
  const labels = Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) =>
    Number((i * step + min).toFixed(2)),
  )
  return {
    y: (val: number) => (s.layer === 'roof' ? (max - val) / (max - min) : (val - min) / (max - min)),
    labels,
  }
}

interface PlotProps {
  overlay?: StudyLayer
  s: Series
  unit: Unit
  width: number
  height: number
  illustrate: boolean
}

// Use a calendar x-axis, independent of dense survey windows. Never bridge
// a missing axis, long gap or flagged segment in illustration mode.
const Plot = memo(function Plot({ s, unit, width, height, illustrate, overlay }: PlotProps) {
  const { y, labels } = scales(s, unit, overlay)
  const roof = s.layer === 'roof'
  const start = yearOf(first(s)),
    end = yearOf(last(s))
  const step = Math.max(1, Math.ceil((end - start) / Math.max(2, width / 65)))
  const years = []
  for (let yr = start; yr <= end; yr += step) {
    const n = dayNumber(yr + '-01-01'),
      x = xFor(s, n) * width
    if (x > 35 && x < width - 30) years.push({ yr, x })
  }
  const gaps = s.points
    .slice(1)
    .flatMap((p, i) =>
      p.day - s.points[i].day > MAX_GAP
        ? [{ key: p.day, a: xFor(s, s.points[i].day) * width, b: xFor(s, p.day) * width }]
        : [],
    )
  const lines = (axis: 'a' | 'b', color: string) => {
    const points = s.points.map((p) =>
      p[axis] === null ? null : { x: xFor(s, p.day) * width, y: y(converted(p[axis], unit)) * height },
    )
    const segments: string[] = []
    const guide: string[] = []
    const dots: string[] = []
    for (let i = 0; i < points.length; i++) {
      const p = points[i]
      if (!p) continue
      const prev = points[i - 1],
        observation = s.points[i],
        prevDay = s.points[i - 1]
      const gap = prev && observation.day - prevDay.day > MAX_GAP
      const move = !prev || gap || Boolean(observation.flag || prevDay?.flag)
      const xy = p.x.toFixed(2) + ',' + p.y.toFixed(2)
      segments.push((move ? 'M' : 'L') + xy)
      if (prev && gap) guide.push('M' + prev.x + ',' + prev.y + ' L' + xy)
      if (move || i === points.length - 1 || points[i + 1] === null || (points[i + 1]?.x ?? 0) - p.x > 3)
        dots.push('M' + xy + 'h.01')
    }
    return (
      <g key={axis} fill="none" stroke={color} strokeLinejoin="round" strokeLinecap="round">
        <path strokeWidth={illustrate ? 2 : 1.8} d={segments.join(' ')} />
        <path strokeWidth="2.9" d={dots.join(' ')} />
        <path strokeWidth="1" strokeDasharray="1 4" opacity=".26" d={guide.join(' ')} />
      </g>
    )
  }
  return (
    <g>
      {labels.map((v) => (
        <g key={v} transform={`translate(0,${height * y(v)})`}>
          <path
            d={`M0 0H${width}`}
            stroke={v === 0 ? '#455668' : '#2a3949'}
            strokeDasharray={v === 0 ? '' : '3 4'}
          />
          <text x="-11" y="3" textAnchor="end">
            {String(v).replace('-', '−')}
          </text>
        </g>
      ))}
      {[
        { yr: start, x: 0 },
        ...years.filter((t) => t.yr !== end),
        ...(start === end ? [] : [{ yr: end, x: width }]),
      ].map(({ yr, x }) => (
        <g key={yr}>
          <path d={`M${x} 0V${height}`} stroke="#253544" />
          <text x={x} y={height + 21} textAnchor="middle">
            {yr}
          </text>
        </g>
      ))}
      {gaps.map((g) => (
        <rect
          key={g.key}
          x={g.a}
          width={g.b - g.a}
          y={height + 3}
          height="2"
          fill="#54677b"
          opacity=".65"
        />
      ))}
      {milestones.flatMap((m) => {
        const d = dayNumber(m.day)
        if (d < first(s) || d > last(s)) return []
        const x = xFor(s, d) * width
        return [
          <g key={d}>
            <line
              x1={x}
              x2={x}
              y1="0"
              y2={height}
              stroke="#b5bdc9"
              opacity=".33"
              strokeDasharray="3 4"
            />
            <path d={`M${x} -4l3.5 3.5 -3.5 3.5 -3.5 -3.5Z`} fill="#95a4b6" />
          </g>,
        ]
      })}
      {lines('a', aColor)}
      {roof && lines('b', bColor)}
      {overlay && (
        <g data-testid="study-points" fill="#151728" strokeWidth="1.3">
          {overlay.points.map((p) =>
            p.day === null || p.day < first(s) || p.day > last(s) ? null : (
              <g key={p.day} transform={`translate(${xFor(s, p.day) * width},0)`}>
                {[p.a, p.b].map((mm, i) =>
                  mm === null ? null : (
                    <path
                      key={i}
                      transform={`translate(0,${y(converted(mm / 25.4, unit)) * height})`}
                      d={
                        overlay.points.length > 4 ? 'M0 -2.2L2.2 0 0 2.2 -2.2 0Z' : 'M0 -5L5 0 0 5 -5 0Z'
                      }
                      stroke={i ? '#ffcaa4' : '#ceb7ff'}
                    />
                  ),
                )}
              </g>
            ),
          )}
        </g>
      )}
    </g>
  )
})

interface TimelineProps {
  overlay?: StudyLayer
  s: Series
  value: Sample
  settings: Settings
  playing: boolean
  toggle: (play: boolean) => void
  patch: (props: Partial<Settings>, fromPlayback?: boolean) => void
  history: () => void
}

export default function Timeline({
  overlay,
  s,
  value,
  settings,
  playing,
  toggle,
  patch,
  history,
}: TimelineProps) {
  const { unit, day, illustrate } = settings
  const [speed, setSpeed] = useState(1)
  const [hover, setHover] = useState<number | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const [size, resize] = useState({ width: 0, height: 0 })
  const start = first(s),
    end = last(s)
  const { width, height } = size
  const { y } = useMemo(() => scales(s, unit, overlay), [s, unit, overlay])
  const stops = useMemo(() => studyStops(s, overlay), [s, overlay])
  const roof = s.layer === 'roof'
  const snap = (d: number) => (illustrate ? clamp(d, start, end) : nearest(stops.points, d))
  const choose = (d: number) => {
    setHover(null)
    patch({ day: d })
  }
  const move = (direction: number) => choose(adjacent(stops, day, direction))

  useLayoutEffect(() => {
    const block = root.current!
    const sizeWatcher = new ResizeObserver(() => {
      const { width, height } = block.getBoundingClientRect()
      resize({ width, height })
    })
    sizeWatcher.observe(block)
    return () => sizeWatcher.disconnect()
  }, [])
  useEffect(() => {
    if (!playing) return
    if (day >= end) {
      toggle(false)
      return
    }
    const next = adjacent(stops, day, 1)
    const delta = next - day
    const between = illustrate && delta > 1 && read(s, day + 1, true).kind === 'illustrated'
    const target = between ? Math.min(day + Math.max(1, Math.ceil(delta / 6)), next) : next
    const delay = clamp((target - day) * 36, 85, 550) / speed
    const timer = window.setTimeout(() => patch({ day: target }, true), delay)
    return () => window.clearTimeout(timer)
  }, [day, playing, end, s, stops, illustrate, patch, speed, toggle])
  function key(e: KeyboardEvent<HTMLInputElement>) {
    const n =
      e.key === 'ArrowLeft' || e.key === 'ArrowDown'
        ? -1
        : e.key === 'ArrowRight' || e.key === 'ArrowUp'
          ? 1
          : 0
    if (n) {
      e.preventDefault()
      if (illustrate) choose(clamp(day + n, start, end))
      else move(n)
    }
    if (e.key === 'PageUp' || e.key === 'PageDown') {
      e.preventDefault()
      choose(snap(day + (e.key === 'PageUp' ? 90 : -90)))
    }
  }
  function play() {
    if (day >= end && !playing) patch({ day: start }, true)
    toggle(!playing)
  }
  const x = xFor(s, day) * width
  const preview = hover === null ? null : read(s, hover, illustrate)
  const studyPreview = preview && studyReading(overlay, preview.day)
  const studyNow = studyReading(overlay, day)
  return (
    <section className="timeline" aria-label="Survey timeline">
      <div className="playback">
        <div className="playback-heading">
          <span className="eyebrow">Selected date</span>
          <button onClick={() => choose(end)} className="latest-jump">
            Latest <ChevronsRight size={14} />
          </button>
        </div>
        <label className="date-label">
          <time dateTime={isoDay(day)}>{displayDate(day)}</time>
          <CalendarDays size={16} />
          <input
            type="date"
            aria-label="Observation date"
            value={isoDay(day)}
            min={isoDay(start)}
            max={isoDay(end)}
            onClick={(e) => {
              try {
                e.currentTarget.showPicker()
              } catch {
                /* native input remains operable */
              }
            }}
            onChange={(e) => {
              const t = dayNumber(e.target.value)
              if (Number.isFinite(t) && t >= start && t <= end) choose(t)
            }}
          />
        </label>
        <div className="transport">
          <button
            className="play"
            aria-label={playing ? 'Pause playback' : 'Play history'}
            onClick={play}
          >
            {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
          </button>
          <button aria-label="Previous observation" disabled={day === start} onClick={() => move(-1)}>
            <ChevronLeft />
          </button>
          <button aria-label="Next observation" disabled={day === end} onClick={() => move(1)}>
            <ChevronRight />
          </button>
          <button
            className="speed"
            aria-label={`Playback speed ${speed}×. Change speed`}
            onClick={() => setSpeed(speed === 1 ? 2 : speed === 2 ? 4 : 1)}
          >
            {speed}×
          </button>
        </div>
      </div>
      <div className="history-chart">
        <div className="chart-header">
          <div className="chart-name">
            <ChartNoAxesCombined size={15} />
            <h2>
              {roof ? 'Roof deflection' : 'Settlement'} <span>({unit})</span>
            </h2>
          </div>
          <div className="chart-legend">
            <span>
              <i style={{ background: aColor }} />
              {roof ? 'East–west' : 'Down +'}
            </span>
            {roof && (
              <span>
                <i style={{ background: bColor }} />
                North–south
              </span>
            )}
          </div>
          <button className="milestones" onClick={history}>
            <Flag size={13} /> Milestones
          </button>
          <label className="checkbox">
            <input
              type="checkbox"
              disabled={!!overlay}
              title={overlay ? 'Remove the study layer to interpolate the Slate series' : undefined}
              checked={illustrate}
              onChange={(e) =>
                patch({
                  illustrate: e.target.checked,
                  day: e.target.checked ? day : nearest(s.points, day),
                })
              }
            />
            <span />
            Interpolate
          </label>
        </div>
        <div ref={root} className="chart-stage" data-testid="plot">
          {width > 0 && (
            <svg width="100%" height="100%" overflow="visible" aria-hidden="true">
              <Plot
                s={s}
                overlay={overlay}
                width={width}
                height={height}
                unit={unit}
                illustrate={illustrate}
              />
              {preview && (
                <line
                  x1={xFor(s, preview.day) * width}
                  x2={xFor(s, preview.day) * width}
                  y1={0}
                  y2={height}
                  stroke="#8198aa"
                  strokeDasharray="3 4"
                />
              )}
              <line
                x1={x}
                x2={x}
                y1="-5"
                y2={height + 3}
                stroke="#e6eef8"
                strokeWidth="1.25"
                data-testid="date-cursor"
              />
              {[value.a, value.b].map((v, i) =>
                v === null ? null : (
                  <circle
                    key={i}
                    cx={x}
                    cy={y(converted(v, unit)) * height}
                    r={4.3}
                    stroke={i ? bColor : aColor}
                    strokeWidth="2"
                    fill={value.kind === 'observed' ? (i ? bColor : aColor) : '#101b29'}
                  />
                ),
              )}
              <path d={`M${x - 4} -7h8l-4 5Z`} fill="#fff" />
            </svg>
          )}
          {preview && (
            <div
              className="chart-tip"
              style={{ left: clamp(xFor(s, preview.day) * width, 68, width - 70) }}
            >
              {displayDate(preview.day)}
              <b>
                {preview.kind === 'unavailable'
                  ? overlay
                    ? 'No Slate reading'
                    : 'No reading'
                  : (preview.kind === 'illustrated' ? 'Illustration ' : '≈ ') +
                    valueText(preview.a, unit, s.decimals) +
                    (roof ? ' / ' + valueText(preview.b, unit, s.decimals) : '') +
                    ' ' +
                    unit}
              </b>
              {studyPreview && (
                <b className="study-tip">Stewart · {studyText(studyPreview, roof, unit)}</b>
              )}
            </div>
          )}
          <input
            type="range"
            min={start}
            max={end}
            step="1"
            value={day}
            aria-label="Survey timeline"
            aria-valuetext={
              displayDate(day) +
              ', ' +
              value.kind +
              (studyNow ? ', Stewart ' + studyText(studyNow, roof, unit) : '')
            }
            onChange={(e) => choose(snap(e.currentTarget.valueAsNumber))}
            onKeyDown={key}
            onPointerMove={(e) => {
              if (e.pointerType === 'mouse' && e.buttons === 0 && !playing) {
                const rect = root.current!.getBoundingClientRect()
                setHover(
                  snap(
                    Math.round(
                      start + clamp((e.clientX - rect.left) / rect.width, 0, 1) * (end - start),
                    ),
                  ),
                )
              }
            }}
            onPointerLeave={() => setHover(null)}
          />
        </div>
      </div>
    </section>
  )
}
