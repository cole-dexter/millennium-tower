import { readFileSync } from 'node:fs'
import { describe, it, expect } from 'vitest'
import accepted from '../data/accepted.json'
import study from '../data/study.json'
import { equivalentAngle, prismEquivalent, historicalHeightM, streetHeightM } from '../src/angle'
import {
  dayNumber,
  isoDay,
  first,
  last,
  loadSettings,
  linkTo,
  parseArchive,
  read,
  primaryId,
} from '../src/domain'
import { parseSources } from '../src/Panels'
import { reportChanges, headline, movement } from '../src/reports'
import type { ReleasePair } from '../src/reports'
import { studyStops, scales } from '../src/Timeline'
import { studyReading, studyText, layer, checkpoints, overlap } from '../src/studyData'
import { poseFor } from '../src/model/math'

const readAsset = (name: string) =>
  JSON.parse(readFileSync(new URL('../public/data/' + name + '.json', import.meta.url), 'utf8'))
const archive = parseArchive(readAsset('observations'))
const sources = parseSources(readAsset('sources'), archive)
const prism = archive.series.find((s) => s.id === primaryId)!
const planar = archive.series.find((s) => s.id === 'roof.planar.history')!
const endpoint = read(prism, last(prism))
const report = (pair: ReleasePair = accepted) =>
  reportChanges(archive, sources, pair, dayNumber('2026-12-26'))
const change = (mutate: (p: ReleasePair) => void) => {
  const pair: ReleasePair = structuredClone(accepted)
  mutate(pair)
  return report(pair).rows[0].result.status
}

describe('comparison between two reviewed publications', () => {
  it('takes the April and July survey dates from different sources', () => {
    const r = report()
    expect(r.verified).toBe(true)
    expect(r.previous).toMatchObject({ number: 142, issued: '2026-04-29', asOf: '2026-04-20' })
    expect(r.current).toMatchObject({ number: 143, issued: '2026-07-27', asOf: '2026-07-23' })
    expect(r.previous.sha256).not.toEqual(r.current.sha256)
    expect(
      r.rows.map(
        ({ result: r }) =>
          r.status === 'comparable' && [r.before.day, r.after.day, r.before.values, r.after.values],
      ),
    ).toEqual([
      ['2026-04-20', '2026-07-21', [-26, 11.1], [-26.3, 11]],
      ['2026-04-20', '2026-07-20', [-24.5, 10.9], [-24.5, 11.2]],
      ['2026-04-20', '2026-07-20', [1.41], [1.46]],
      ['2026-04-20', '2026-07-20', [17.4], [17.4]],
    ])
  })
  it('preserves sign, axis, rounding and conservative two-endpoint allowances', () => {
    const r = report()
    expect(r.rows.map(({ result }) => headline(result, 'in'))).toEqual([
      '≈ 0.3 in west',
      '≈ 0.3 in north',
      '≈ 0.05 in down',
      'Within allowance',
    ])
    expect(r.rows.map(({ result }) => headline(result, 'cm'))).toEqual([
      '≈ 0.8 cm west',
      '≈ 0.8 cm north',
      '≈ 0.13 cm down',
      'Within allowance',
    ])
    const row = r.rows[0].result
    if (row.status !== 'comparable') throw Error('Missing prism pair')
    expect(row.changes).toEqual([
      { axis: 'east', delta: -0.3, allowance: 0.2, resolved: true },
      { axis: 'north', delta: -0.1, allowance: 0.2, resolved: false },
    ])
    expect(movement(row.changes[1], 'in', 1)).toBe('0.1 in south')
    expect(movement({ axis: 'down', delta: -0.04, allowance: 0.02, resolved: true }, 'in', 2)).toBe(
      '0.04 in up',
    )
    expect(movement({ axis: 'east', delta: 0, allowance: 0.2, resolved: false }, 'in', 1)).toBe(
      'Same rounded value',
    )
  })
  it('requires both documents, matching hashes, unique numbers and a matched collection date', () => {
    for (const s of [
      null,
      { ...sources, checked: '2026-12-01' },
      { ...sources, reports: sources.reports.slice(0, 1) },
      { ...sources, reports: [...sources.reports, sources.reports[1]] },
    ]) {
      const r = reportChanges(archive, s)
      expect(r.verified).toBe(false)
      expect(r.rows.every(({ result }) => result.status === 'Unverified source')).toBe(true)
    }
    expect(change((p) => (p.previous.source.sha256 = 'e'.repeat(64)))).toBe('Unverified source')
    expect(change((p) => (p.current.source.url = p.previous.source.url))).toBe('Unverified source')
    expect(change((p) => (p.current.source = p.previous.source))).toBe('Unverified source')
    expect(change((p) => (p.axes = 'geographic'))).toBe('Unverified source')
    expect(change((p) => (p.unit = 'mm'))).toBe('Unverified source')
  })
  it('holds conflicting or revised histories out of the summary', () => {
    expect(change((p) => p.revised.push(primaryId))).toBe('Revised history')
    expect(change((p) => (p.previous.series[0].values[0] = 5))).toBe('Conflicting values')
    expect(change((p) => (p.current.series[0].day = '2026-07-02'))).toBe('Conflicting values')
    expect(change((p) => p.previous.series.push(p.previous.series[0]))).toBe('Conflicting values')
    expect(change((p) => (p.current.series[0].page = 9))).toBe('Conflicting values')
  })
  it('suppresses changed methods, reference states and digitization conventions', () => {
    for (const patch of [
      { method: 'planar' },
      { columns: ['north', 'east'] },
      { baseline: '2021-05-13' },
      { error: 0.01 },
      { decimals: 2 },
      { figure: '06' },
    ]) {
      expect(change((p) => Object.assign(p.previous.series[0], patch))).toBe('Incompatible series')
    }
  })
  it('keeps missing, post-cutoff, flagged and unchanged-sample states separate', () => {
    expect(change((p) => p.current.series.shift())).toBe('Missing reading')
    expect(change((p) => p.current.series[0].values.pop())).toBe('Missing reading')
    expect(change((p) => (p.current.series[0].values[1] = null))).toBe('Missing reading')
    expect(change((p) => (p.current.series[0].values[0] = NaN))).toBe('Missing reading')
    expect(change((p) => (p.current.series[0].day = '2026-07-28'))).toBe('Missing reading')
    expect(change((p) => (p.previous.series[0].flag = 'moved-prism'))).toBe('Flagged reading')
    expect(change((p) => (p.current.series[0].flag = 'incomplete-pair'))).toBe('Flagged reading')
    const prior = accepted.previous.series[0]
    const shortened = { ...prism, points: prism.points.filter((p) => p.day <= dayNumber(prior.day)) }
    const result = reportChanges({ ...archive, series: [shortened] }, sources, {
      ...accepted,
      current: { ...accepted.current, series: [prior] },
    })
    expect(result.rows[0].result.status).toBe('No new sample')
    expect(result.rows[1].result.status).toBe('Missing reading')
  })
  it('keeps the comparison fixed when a newer listing is pending or samples age', () => {
    expect(report().stale).toBe(true)
    expect(reportChanges(archive, sources, accepted, dayNumber('2026-11-17')).stale).toBe(false)
    const latest = reportChanges({ ...archive, latestListed: 144 }, sources)
    expect(latest.pending).toBe(true)
    expect(latest.current.number).toBe(143)
    expect(latest.rows).toEqual(report().rows)
  })
})

describe('real displacement equivalent, independent of the tower mesh and view', () => {
  it('uses the above-mat height in metres, including the mm conversion', () => {
    expect(historicalHeightM).toBe(185)
    expect(streetHeightM).toBe(180.4)
    const result = prismEquivalent(prism, endpoint)!
    expect(result.degrees).toBeCloseTo(0.224256407596, 10)
    expect(result.offsetMm).toBeCloseTo(Math.hypot(26.3, 11) * 25.4, 10)
    expect(equivalentAngle(-414.417, 170.408)!.degrees).toBeCloseTo(0.13877481066, 10)
    expect(equivalentAngle(0, 0)).toEqual({ offsetMm: 0, degrees: 0 })
    expect(equivalentAngle(-185000, 0)?.degrees).toBe(45)
    expect(equivalentAngle(0, 185000)?.degrees).toBe(45)
    expect(equivalentAngle(NaN, 1)).toBeNull()
  })
  it('cannot calculate an angle from incompatible, missing, flagged or interpolated observations', () => {
    for (const s of archive.series)
      if (s.id !== primaryId) expect(prismEquivalent(s, endpoint)).toBeNull()
    expect(prismEquivalent({ ...prism, baseline: '2021-05-13' }, endpoint)).toBeNull()
    for (const row of [
      { a: null },
      { b: null },
      { flag: 'prism-moved' },
      { kind: 'illustrated' as const },
      { kind: 'unavailable' as const },
    ]) {
      expect(prismEquivalent(prism, { ...endpoint, ...row })).toBeNull()
    }
    const flagged = prism.points.filter((p) => p.flag)
    expect(flagged.length).toBeGreaterThan(0)
    for (const p of flagged) expect(prismEquivalent(prism, read(prism, p.day))).toBeNull()
  })
})

describe('Stewart checkpoints stay independent of the Slate archive', () => {
  const sat = checkpoints.find((l) => l.id === 'satellite')!
  const day = dayNumber('2017-03-01')
  const sample = studyReading(sat, day)!
  it('exposes the verified roof pairs only on their own survey dates', () => {
    expect(sat.official).toBeNull()
    expect(sample.a).toBeCloseTo(-315.179 / 25.4, 8)
    expect(sample.b).toBeCloseTo(154.883 / 25.4, 8)
    expect(studyText(sample, true, 'in')).toBe('12.4 in west · 6.1 in north')
    expect(studyText(sample, true, 'cm')).toBe('31.5 cm west · 15.5 cm north')
    expect(studyReading(sat, day - 1)).toBeUndefined()
    expect(read(planar, day).kind).toBe('unavailable')
    const lastRoofDay = dayNumber('2020-07-09')
    for (const [id, east, north] of [
      ['prism', -414.417, 170.408],
      ['planar', -409.643, 178.669],
    ] as const) {
      const source = checkpoints.find((l) => l.id === id)!
      expect(source.points).toEqual([{ day: lastRoofDay, a: east, b: north }])
      expect(studyReading(source, lastRoofDay)).toMatchObject({ a: east / 25.4, b: north / 25.4 })
      expect(studyReading(source, lastRoofDay - 1)).toBeUndefined()
      expect(overlap(source, archive)).toMatchObject({ compared: 2, within: 2 })
    }
  })
  it('never fills study gaps or emits a vector from one horizontal component', () => {
    const other = layer('prism', [
      { day, a: -254, b: null },
      { day: day + 1, a: null, b: null },
    ])
    expect(studyReading(other, day + 1)).toBeUndefined()
    const point = studyReading(other, day)!
    expect(studyText(point, true, 'in')).toBe('10.0 in west · N–S unavailable')
    expect(poseFor(point, 50, false, false, false, {}, null, []).observed).toBeNull()
    const v = poseFor(sample, 25, false, false, false, {}, null, []).observed!
    expect(v[0]).toBeCloseTo((-315.179 * 25) / 304.8, 8)
    expect(v[2]).toBeCloseTo((-154.883 * 25) / 304.8, 8)
  })
  it('merges exact display stops without altering the official series or bridging gaps', () => {
    const l = layer('satellite', [
      ...sat.points,
      { day: first(planar) - 1, a: 3, b: 4 },
      { day: last(planar), a: 3, b: 4 },
      { day: last(planar) + 1, a: 3, b: 4 },
    ])
    const display = studyStops(planar, l)
    expect(display.points).toHaveLength(planar.points.length + 1)
    expect(display.points.find((p) => p.day === day)).toEqual({ day, a: null, b: null, flag: '' })
    expect(planar.points.some((p) => p.day === day)).toBe(false)
    expect(first(display)).toBe(first(planar))
    expect(last(display)).toBe(last(planar))
    expect(scales(planar, 'cm', sat).y(-31.5179)).toBeGreaterThan(0)
  })
  it('carries only a compatible named overlay in the link, with interpolation disabled', () => {
    const q = '?series=roof.planar.history&date=2017-03-01&study=satellite&between=1'
    const view = loadSettings(archive, q)
    expect(view).toMatchObject({ day, study: 'satellite', illustrate: false, id: planar.id })
    expect(loadSettings(archive, linkTo(view))).toEqual(view)
    for (const k of ['__proto__', 'prism', 'unknown', 'settlement', 'marker.B'])
      expect(loadSettings(archive, q.replace('satellite', k)).study).toBeUndefined()
    expect(linkTo(view)).not.toContain('315')
  })
  it('binds published counts to a named source revision and computes overlaps only by identical days', () => {
    expect(study.review.sha256).toBe(archive.source.sha256)
    expect(study.review.planar.compared - study.review.planar.within).toBe(77)
    expect(study.review.planar.maxIn).toBe(0.863)
    expect(overlap(sat, archive)).toBeNull()
    const avg = checkpoints.find((l) => l.id === 'settlement')!
    expect(overlap(avg, archive)).toMatchObject({ compared: 2, within: 2 })
    const probe = layer('prism', [
      { day: null, a: 1, b: 2 },
      { day: endpoint.day, a: (endpoint.a! + 0.11) * 25.4, b: (endpoint.b! - 0.863) * 25.4 },
      { day: endpoint.day + 1, a: 1, b: 2 },
    ])
    const o = overlap(probe, archive)!
    expect(o.compared).toBe(2)
    expect(o.within).toBe(1)
    expect(o.maxIn).toBeCloseTo(0.863, 6)
    expect([...o.outside].map(isoDay)).toEqual(['2026-07-21'])
  })
})
