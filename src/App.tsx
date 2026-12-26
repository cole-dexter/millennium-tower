import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { Box, BookOpen, Database, FileText, Link2, Menu, Activity, ArrowUpRight, X } from 'lucide-react'
import type { Archive, Settings, Sources } from './domain'
import {
  displayDate,
  isStale,
  last,
  linkTo,
  loadSettings,
  moveSeries,
  read,
  methodLabel,
  valueText,
  studyTargets,
} from './domain'
import type { StudyKey } from './domain'
import { checkpoints, studyReading, studyText } from './studyData'
import type { StudyLayer } from './studyData'
import Readout from './Readout'
import Viewport from './model/Viewport'
import Timeline from './Timeline'
import Panels, { parseSources } from './Panels'
import type { Panel } from './Panels'
import { ChangeBanner } from './Comparisons'
import { reportChanges } from './reports'

export default function App({ data }: { data: Archive }) {
  const [settings, update] = useState(() => loadSettings(data, window.location.search))
  const [panel, open] = useState<Panel | null>(null)
  const [sources, setSources] = useState<Sources | null>(null)
  const [sourceUnavailable, markUnavailable] = useState(false)
  const [playing, toggle] = useState(false)
  const studyControl = useRef<HTMLButtonElement>(null)
  const [workbook, setWorkbook] = useState<StudyLayer[] | null>(null)
  const [studyChoice, chooseStudy] = useState<StudyKey>(() => settings.study ?? 'satellite')
  const overlay = (workbook ?? checkpoints).find((l) => l.id === settings.study)
  const marker = studyReading(overlay, settings.day)
  const summary = useMemo(() => reportChanges(data, sources), [data, sources])
  const active = data.series.find((row) => row.id === settings.id)!
  const latestSurvey = Math.max(...data.series.map(last))
  const value = read(active, settings.day, settings.illustrate)
  const patch = useCallback((updates: Partial<Settings>, playback = false) => {
    if (!playback) toggle(false)
    update((previous) => {
      const next = { ...previous, ...updates }
      if (next.study && studyTargets[next.study] !== next.id) delete next.study
      return next
    })
  }, [])
  function show(name: Panel) {
    toggle(false)
    open(name)
  }
  function select(id: string) {
    const target = data.series.find((row) => row.id === id)
    if (target) patch(moveSeries(active, target, settings))
  }
  function jump(id: string, day: number) {
    patch({ id, day, study: undefined, illustrate: false, referenceOnly: false })
    open(null)
  }
  function compareStudy(id: StudyKey, day: number) {
    const target = studyTargets[id]
    const s = data.series.find((row) => row.id === target)!
    if (day < s.points[0].day || day > last(s)) return
    chooseStudy(id)
    patch({ id: target, day, study: id, illustrate: false, referenceOnly: false, view: 'orbit' })
    open(null)
    requestAnimationFrame(() => {
      studyControl.current?.focus({ preventScroll: true })
      studyControl.current?.scrollIntoView({ block: 'nearest' })
    })
  }
  useEffect(() => {
    if (playing) return
    const query = linkTo(settings)
    if (window.location.search !== query) window.history.replaceState(null, '', query)
  }, [settings, playing])
  useEffect(() => {
    const back = () => {
      toggle(false)
      update(loadSettings(data, window.location.search))
    }
    const hide = () => {
      if (document.hidden) toggle(false)
    }
    window.addEventListener('popstate', back)
    document.addEventListener('visibilitychange', hide)
    return () => {
      window.removeEventListener('popstate', back)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [data])
  useEffect(() => {
    const c = new AbortController()
    let active = true
    const timer = setTimeout(() => c.abort(), 12000)
    void fetch('/data/sources.json', { credentials: 'omit', signal: c.signal })
      .then((r) => {
        if (!r.ok) throw new Error('Index unavailable')
        return r.json()
      })
      .then((raw) => {
        if (active) setSources(parseSources(raw, data))
      })
      .catch(() => {
        if (active) markUnavailable(true)
      })
      .finally(() => clearTimeout(timer))
    return () => {
      active = false
      clearTimeout(timer)
      c.abort()
    }
  }, [data])
  return (
    <>
      <a className="skip" href="#visualization">
        Skip to measurements
      </a>
      <header className="site-header">
        <a href="/" className="brand" aria-label="Millennium Tower Tracker, reset">
          <img src="/tower.svg" width="35" height="35" alt="" />
          <span>
            Tower <span>Tracker</span>
          </span>
        </a>
        <nav aria-label="Main">
          <button className="active" aria-current="page" onClick={() => patch({ view: 'orbit' })}>
            <Box />
            Explorer
          </button>
          <button onClick={() => show('data')}>
            <Database />
            Data table
          </button>
          <button onClick={() => show('method')}>
            <BookOpen />
            Methodology
          </button>
          <button onClick={() => show('sources')}>
            <FileText />
            Sources
          </button>
        </nav>
        <div className="utilities">
          <div className="units segmented" role="group" aria-label="Display units">
            {(['in', 'cm'] as const).map((unit) => (
              <button
                key={unit}
                aria-label={unit === 'in' ? 'in, Inches' : 'cm, Centimeters'}
                aria-pressed={unit === settings.unit}
                onClick={() => patch({ unit })}
              >
                {unit}
              </button>
            ))}
          </div>
          <button className="share" aria-label="Share this view" onClick={() => show('share')}>
            <Link2 size={17} />
            <span>Share</span>
          </button>
          <button
            className="mobile-menu"
            aria-label="Open readings, data and sources"
            onClick={() => show('latest')}
          >
            <Menu size={21} />
          </button>
        </div>
      </header>
      <main id="visualization">
        <p className="sr-only" role="status" aria-atomic="true">
          {playing
            ? 'Playing survey history'
            : [
                displayDate(value.day),
                methodLabel(active),
                value.kind === 'observed'
                  ? 'Digitized observation'
                  : value.kind === 'illustrated'
                    ? 'Interpolated illustration'
                    : 'No reading',
                ...(active.layer === 'roof' ? ['project east', 'project north'] : ['down']).map(
                  (axis, i) => {
                    const n = i === 0 ? value.a : value.b
                    return n === null
                      ? axis + ' unavailable'
                      : axis +
                          ' ' +
                          valueText(n, settings.unit, active.decimals, true) +
                          ' ' +
                          settings.unit
                  },
                ),
                ...(overlay
                  ? [
                      'Stewart ' +
                        overlay.label +
                        (marker
                          ? ' ' + studyText(marker, active.layer === 'roof', settings.unit)
                          : ' unavailable'),
                    ]
                  : []),
              ].join(', ')}
        </p>
        <ChangeBanner
          summary={summary}
          unit={settings.unit}
          open={() => show('changes')}
          waiting={!sources && !sourceUnavailable}
        />
        <section className="hero" aria-label="Tower explorer">
          <Readout
            data={data}
            settings={settings}
            s={active}
            value={value}
            patch={patch}
            select={select}
            latest={() => show('latest')}
            method={() => show('method')}
            history={() => show('history')}
            angle={() => show('angle')}
            study={(satellite) => {
              if (satellite) chooseStudy('satellite')
              show('study')
            }}
          />
          <Viewport
            study={marker}
            s={active}
            settings={settings}
            data={data}
            value={value}
            patch={patch}
            select={select}
          />
          {overlay && (
            <div className="study-bar">
              <button
                ref={studyControl}
                onClick={() => {
                  if (settings.study) chooseStudy(settings.study)
                  show('study')
                }}
              >
                <span>◇ Stewart · {overlay.label}</span>
                <strong>
                  {marker
                    ? studyText(marker, active.layer === 'roof', settings.unit)
                    : 'No study value on this date'}
                </strong>
                <span>
                  {workbook ? 'Local workbook' : 'Checkpoints only'} <ArrowUpRight size={14} />
                </span>
              </button>
              <button aria-label="Remove study layer" onClick={() => patch({ study: undefined })}>
                <X size={16} />
              </button>
            </div>
          )}
        </section>
        <Timeline
          overlay={overlay}
          s={active}
          settings={settings}
          value={value}
          playing={playing}
          toggle={toggle}
          patch={patch}
          history={() => show('history')}
        />
      </main>
      <footer className="site-footer">
        <button onClick={() => show('latest')}>
          <Activity size={14} />
          Periodic surveys <i /> Last reading {displayDate(latestSurvey)}{' '}
          {isStale(latestSurvey) && <span className="stale">Over 120 days old</span>}
          <ArrowUpRight size={13} />
        </button>
        <span>
          {sourceUnavailable ? (
            <button className="stale" onClick={() => show('sources')}>
              Source index unavailable
            </button>
          ) : data.latestListed > data.source.number ? (
            'New report pending review · '
          ) : (
            ''
          )}
          Sources checked {displayDate(data.checked)} <i />{' '}
          <button onClick={() => show('method')}>About this model</button>
        </span>
      </footer>
      {panel && (
        <Panels
          workbook={workbook}
          setWorkbook={setWorkbook}
          studyChoice={studyChoice}
          compareStudy={compareStudy}
          summary={summary}
          name={panel}
          data={data}
          s={active}
          sources={sources}
          settings={settings}
          show={show}
          close={() => open(null)}
          jump={jump}
        />
      )}
    </>
  )
}
