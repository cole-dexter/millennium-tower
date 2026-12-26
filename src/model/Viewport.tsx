import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent as Pointer, RefObject } from 'react'
import {
  Box,
  Minus,
  Plus,
  RotateCcw,
  Maximize2,
  Minimize2,
  Scan,
  MoveHorizontal,
  MoveVertical,
  Hand,
  Eye,
  EyeOff,
  Layers3,
} from 'lucide-react'
import { first, last, clamp, read, valueText, SCALES, VERTICAL, VIEWS } from '../domain'
import type { Archive, Series, Sample, Settings, View } from '../domain'
import { Compass, Diagram } from './Diagram'
import { coordinates, DEFAULT_PITCH, DEFAULT_YAW, poseFor, cameraFor } from './math'
import type { Frame, Pose } from './math'
import type { createRenderer } from './renderer'

interface Props {
  study?: Sample
  data: Archive
  s: Series
  value: Sample
  settings: Settings
  patch: (updates: Partial<Settings>) => void
  select: (id: string) => void
}

type Engine = ReturnType<typeof createRenderer>
type Status = 'loading' | 'webgl' | 'fallback'
const initial = { yaw: DEFAULT_YAW, pitch: DEFAULT_PITCH, zoom: 1 }
const cameraNames: Record<View, string> = { orbit: '3D', ew: 'E–W', ns: 'N–S', plan: 'Plan' }
const cameraTitles: Record<View, string> = {
  orbit: 'Orbit the model',
  ew: 'Project east–west elevation',
  ns: 'Project north–south elevation',
  plan: 'Plan view',
}
const cameraIcons = { orbit: Box, ew: MoveHorizontal, ns: MoveVertical, plan: Scan }

function useRenderer(canvas: RefObject<HTMLCanvasElement | null>, frame: Frame, pose: Pose) {
  const engine = useRef<Engine | null>(null)
  const [status, setStatus] = useState<Status>('loading')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const target = canvas.current
    if (!target) return
    let gone = false
    function lost(event: Event) {
      event.preventDefault()
      setStatus('fallback')
    }
    function restored() {
      setAttempt((t) => t + 1)
    }
    target.addEventListener('webglcontextlost', lost)
    target.addEventListener('webglcontextrestored', restored)
    void (async () => {
      try {
        if (!target.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' }))
          throw new Error()
        const { createRenderer } = await import('./renderer')
        if (!gone) {
          engine.current = createRenderer(target)
          setStatus('webgl')
        }
      } catch {
        if (!gone) setStatus('fallback')
      }
    })()
    return () => {
      gone = true
      target.removeEventListener('webglcontextlost', lost)
      target.removeEventListener('webglcontextrestored', restored)
      engine.current?.dispose()
      engine.current = null
    }
  }, [canvas, attempt])

  // The reference model is static across dates. Only the SVG annotation
  // changes during playback. Orbit renders are scheduled at display cadence.
  const poseRef = useRef(pose)
  useLayoutEffect(() => {
    poseRef.current = pose
  }, [pose])
  useLayoutEffect(() => {
    if (!engine.current || status !== 'webgl' || !frame.width) return
    try {
      engine.current.draw(frame, poseRef.current)
    } catch {
      setStatus('fallback')
    }
  }, [frame, status, pose.referenceOnly])
  return status
}

export default function Viewport({ data, s, value, settings, patch, select, study }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const region = useRef<HTMLDivElement>(null)
  const drag = useRef(new Map<number, { x: number; y: number }>())
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [camera, setCamera] = useState(initial)
  const [expanded, setExpanded] = useState(false)
  const [dragging, setDragging] = useState(false)
  const expandButton = useRef<HTMLButtonElement>(null)
  const foundation = s.layer === 'settlement'
  const { cutaway, view, referenceOnly, unit } = settings
  const scale = foundation ? settings.settlementScale : settings.roofScale
  const frame = useMemo(
    () => ({ ...size, ...camera, view, foundation, cutaway, expanded }),
    [size, camera, view, foundation, cutaway, expanded],
  )
  const markerPoints = useMemo(() => {
    if (!foundation || view !== 'plan') return []
    return data.series.flatMap((item) => {
      if (
        !item.marker ||
        item.reference !== s.reference ||
        first(item) > value.day ||
        last(item) < value.day
      )
        return []
      const sample = read(item, value.day, settings.illustrate)
      const a = sample.a
      const [x, z] = coordinates(data.locations[item.marker])
      return a === null || sample.flag === 'early-history'
        ? []
        : [{ id: item.marker, x, z, value: a, illustrated: sample.kind === 'illustrated' }]
    })
  }, [data, foundation, s.reference, settings.illustrate, value.day, view])
  const pose = poseFor(
    value,
    scale,
    foundation,
    referenceOnly,
    cutaway,
    data.locations,
    s.marker,
    markerPoints,
  )
  const status = useRenderer(canvas, frame, pose)
  useLayoutEffect(() => {
    const root = region.current!
    const observer = new ResizeObserver(() => {
      const { width, height } = root.getBoundingClientRect()
      setSize({ width, height })
    })
    observer.observe(root)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (!expanded) return
    const root = region.current!
    const siblings = [
      ...document.querySelectorAll<HTMLElement>(
        '.site-header,.readout,.timeline,.site-footer,.skip,.report-banner,.study-bar',
      ),
    ]
    for (const item of siblings) item.inert = true
    const back = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setExpanded(false)
        expandButton.current?.focus()
      }
      if (e.key === 'Tab') {
        const controls = root.querySelectorAll<HTMLElement>('button:not(:disabled), [tabindex="0"]')
        const first = controls[0],
          last = controls[controls.length - 1]
        if (document.activeElement === first && e.shiftKey) {
          e.preventDefault()
          last.focus()
        } else if (document.activeElement === last && !e.shiftKey) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    window.addEventListener('keydown', back)
    return () => {
      for (const item of siblings) item.inert = false
      window.removeEventListener('keydown', back)
    }
  }, [expanded])
  const zoom = (factor: number) => setCamera((c) => ({ ...c, zoom: clamp(c.zoom * factor, 0.65, 2.6) }))
  const spin = (dx: number, dy: number) =>
    setCamera((c) => ({ ...c, yaw: c.yaw - dx * 0.008, pitch: clamp(c.pitch + dy * 0.006, 0.08, 1.27) }))
  const changeCamera = (v: View) => {
    setCamera(initial)
    patch({ view: v })
  }
  const reset = () => changeCamera('orbit')
  function move(e: Pointer<HTMLDivElement>) {
    const points = drag.current,
      old = points.get(e.pointerId)
    if (!old) return
    const other = [...points.entries()].find(([key]) => key !== e.pointerId)?.[1]
    if (other) {
      const a = Math.hypot(old.x - other.x, old.y - other.y),
        b = Math.hypot(e.clientX - other.x, e.clientY - other.y)
      if (a > 1) zoom(b / a)
    } else if (view === 'orbit') {
      spin(e.clientX - old.x, e.clientY - old.y)
    }
    points.set(e.pointerId, { x: e.clientX, y: e.clientY })
  }
  function release(e: Pointer<HTMLDivElement>) {
    drag.current.delete(e.pointerId)
    if (!drag.current.size) setDragging(false)
  }
  useEffect(() => {
    const el = region.current!
    function wheel(e: WheelEvent) {
      if (e.ctrlKey || e.metaKey || !(e.target as Element).closest('.interactive-scene')) return
      e.preventDefault()
      zoom(Math.exp(-0.0016 * clamp(e.deltaY, -200, 200)))
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [])
  const selectMarker = (id: string) => select('settlement.' + id + '.' + s.reference)
  const diagram = foundation && view === 'plan'
  const pileComparison = foundation && cutaway && !diagram
  const colors = markerPoints.map((point) => point.value)
  return (
    <div
      className={
        'viewport ' +
        (expanded ? 'expanded ' : '') +
        (foundation && cutaway ? 'cutaway ' : '') +
        (view === 'orbit' ? '' : 'flat ')
      }
      ref={region}
      data-testid="viewport"
      data-renderer={status}
    >
      <div
        className={'interactive-scene ' + (dragging ? 'dragging' : '')}
        tabIndex={0}
        role="group"
        aria-label="Interactive schematic. Use arrow keys to orbit in 3D, plus and minus to zoom, Home to reset."
        onPointerDown={(e) => {
          if (e.button !== 0 || (e.target as Element).closest('.map-spot')) return
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
          setDragging(true)
        }}
        onPointerMove={move}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
        onDoubleClick={reset}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return
          if (e.key === 'Home') reset()
          else if (e.key === '+' || e.key === '=') zoom(1.15)
          else if (e.key === '-') zoom(1 / 1.15)
          else if (view === 'orbit' && e.key.startsWith('Arrow')) {
            spin(
              e.key === 'ArrowLeft' ? -22 : e.key === 'ArrowRight' ? 22 : 0,
              e.key === 'ArrowUp' ? 16 : e.key === 'ArrowDown' ? -16 : 0,
            )
          } else return
          e.preventDefault()
        }}
      >
        <canvas
          ref={canvas}
          aria-hidden="true"
          style={{ visibility: status === 'webgl' ? 'visible' : 'hidden' }}
        />
        <div className="scene-haze" />
        {size.width > 0 && (
          <Diagram
            study={
              study && !referenceOnly
                ? poseFor(study, scale, foundation, false, cutaway, data.locations, null, []).observed
                : null
            }
            pose={pose}
            frame={frame}
            unit={unit}
            decimals={s.decimals}
            fallback={status === 'fallback'}
            select={selectMarker}
          />
        )}
      </div>
      <div className="camera-tabs segmented" role="group" aria-label="Camera angle">
        {VIEWS.map((viewId) => {
          const Icon = cameraIcons[viewId]
          return (
            <button
              key={viewId}
              type="button"
              aria-pressed={view === viewId}
              title={cameraTitles[viewId]}
              onClick={() => changeCamera(viewId)}
            >
              <Icon size={15} />
              {cameraNames[viewId]}
            </button>
          )
        })}
      </div>
      <Compass yaw={cameraFor(frame).yaw} reset={reset} />
      <div className="camera-tools">
        <div className="tool-stack">
          <button aria-label="Zoom in" disabled={camera.zoom >= 2.6} onClick={() => zoom(1.18)}>
            <Plus />
          </button>
          <button aria-label="Zoom out" disabled={camera.zoom <= 0.65} onClick={() => zoom(1 / 1.18)}>
            <Minus />
          </button>
        </div>
        <div className="tool-stack">
          <button aria-label="Reset view" title="Reset view" onClick={reset}>
            <RotateCcw />
          </button>
          <button
            ref={expandButton}
            aria-label={expanded ? 'Close enlarged view' : 'Enlarge view'}
            title={expanded ? 'Close enlarged view' : 'Enlarge view'}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? <Minimize2 /> : <Maximize2 />}
          </button>
        </div>
      </div>
      {status !== 'webgl' && (
        <div className="render-status" role="status">
          {status === 'loading' ? 'Loading 3D…' : '2D fallback · WebGL unavailable'}
        </div>
      )}
      {expanded && (
        <div className="expanded-heading" role="status">
          {foundation ? 'Settlement' : 'Roof deflection'} ·{' '}
          {new Date(value.day * 86400000).toISOString().slice(0, 10)}
        </div>
      )}
      <div className="scene-foot">
        <div className="view-help">
          {view === 'orbit' && (
            <span>
              <Hand size={14} /> Drag to orbit
            </span>
          )}
          <button
            className="reference-button"
            aria-pressed={referenceOnly}
            aria-label={pileComparison ? 'Original piles only' : 'Show reference only'}
            onClick={() => patch({ referenceOnly: !referenceOnly })}
            title={
              pileComparison
                ? 'Compare the original piles with the completed retrofit'
                : 'Compare with the reference alone'
            }
          >
            {referenceOnly ? <EyeOff size={14} /> : <Eye size={14} />}
            {pileComparison
              ? 'Original piles only'
              : referenceOnly
                ? 'Reference only'
                : 'Show reference only'}
          </button>
          {foundation && !diagram && (
            <button
              className="cutaway-button"
              aria-label={cutaway ? 'Cutaway on, foundation' : 'Cutaway off, foundation'}
              aria-pressed={cutaway}
              onClick={() => patch({ cutaway: !cutaway })}
            >
              <Layers3 size={14} />
              {cutaway ? 'Cutaway on' : 'Cutaway off'}
            </button>
          )}
        </div>
        {diagram ? (
          <span className="map-key">
            {referenceOnly ? (
              'Reference only'
            ) : !colors.length ? (
              'No plotted markers'
            ) : (
              <>
                {valueText(Math.min(...colors), unit, s.decimals)} <i />{' '}
                {valueText(Math.max(...colors), unit, s.decimals)} {unit}{' '}
                {markerPoints.some((m) => m.illustrated) ? (
                  '· illustrated'
                ) : (
                  <span>· {colors.length} markers</span>
                )}
              </>
            )}
          </span>
        ) : (
          <div className="magnify">
            <span>{foundation ? 'Vertical' : 'Roof'} scale</span>
            <div
              role="group"
              aria-label={foundation ? 'Settlement magnification' : 'Roof magnification'}
              className="segmented scales"
            >
              {(foundation ? VERTICAL : SCALES).map((n) => (
                <button
                  key={n}
                  aria-pressed={n === scale}
                  title={n === 1 ? 'Actual displacement' : n + ' times the measured displacement'}
                  onClick={() => patch(foundation ? { settlementScale: n } : { roofScale: n })}
                >
                  {n}×
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
