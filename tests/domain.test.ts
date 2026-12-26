import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  adjacent,
  angleLabel,
  converted,
  dayNumber,
  displayDate,
  first,
  flagNotes,
  isStale,
  isoDay,
  last,
  linkTo,
  loadSettings,
  lowerBound,
  MAX_GAP,
  moveSeries,
  nearest,
  parseArchive,
  primaryId,
  read,
  validateDay,
  validPDF,
  valueText,
} from '../src/domain'
import type { Series, Settings } from '../src/domain'
import { parseSources } from '../src/Panels'
import { scales } from '../src/Timeline'

const readFile = (file: string) =>
  readFileSync(new URL('../public/data/' + file, import.meta.url), 'utf8')
const raw = readFile('observations.json')
const original = () => JSON.parse(raw)
const sources = () => JSON.parse(readFile('sources.json'))
const data = parseArchive(original())
const find = (id: string) => data.series.find((s) => s.id === id)!
const prism = find(primaryId)
const planar = find('roof.planar.history')
const settlement = find('settlement.planar.history')
const base = loadSettings(data, '')

describe('independent source and measurement dates', () => {
  it('verifies the archive and source ledger against each other', () => {
    const src = parseSources(sources(), data)
    expect(src.reports).toHaveLength(143)
    expect(src.reports.flatMap((r) => r.supplements)).toHaveLength(58)
    expect(src.reports.filter((r) => r.sha256)).toHaveLength(13)
    expect(src.reports[0].sha256).toBe(
      '02e96b31e6ddde262285f205c852cfb37a12fba4bd4ff8d5a5a0c97a22bd7b32',
    )
    expect(data.source.issued).toBe('2026-07-27')
    expect(data.source.asOf).toBe('2026-07-23')
    expect(data.checked).toBe('2026-12-26')
    expect(data.series).toHaveLength(67)
    expect(Object.keys(data.locations)).toHaveLength(31)
    const count = data.series.reduce(
      (acc, s) => acc + s.points.reduce((n, p) => n + Number(p.a !== null) + Number(p.b !== null), 0),
      0,
    )
    expect(count).toBe(21_395)
    expect(readFile('observations.csv').trim().split('\n').length).toBe(count + 1)
  })
  it('keeps different roof and settlement endpoints', () => {
    expect(isoDay(last(prism))).toBe('2026-07-21')
    expect(isoDay(last(planar))).toBe('2026-07-20')
    expect(isoDay(last(settlement))).toBe('2026-07-20')
    expect(read(prism, last(prism))).toMatchObject({ a: -26.3, b: 11, kind: 'observed' })
    expect(read(planar, last(planar))).toMatchObject({ a: -24.5, b: 11.2 })
    expect(read(settlement, last(settlement))).toMatchObject({ a: 17.4, b: null })
    expect(read(settlement, last(prism), true).kind).toBe('unavailable')
  })
  it('preserves different relative baselines and explicit source zeros', () => {
    for (const s of data.series.filter((s) => s.reference === 'retrofit')) {
      expect(isoDay(first(s))).toBe(s.method === 'prism' ? '2021-05-13' : '2021-05-10')
      expect(s.points[0].a).toBe(0)
      expect(s.points[0].b).toBe(s.layer === 'roof' ? 0 : null)
    }
    expect(find('roof.prism.retrofit').points.at(-1)).toMatchObject({ a: -8.3, b: 4 })
    expect(find('settlement.planar.retrofit').points.at(-1)?.a).toBe(1.46)
    expect(find('settlement.LE-24.retrofit')).toBeUndefined()
    expect(isoDay(last(find('settlement.SM-32.retrofit')))).toBe('2021-09-27')
  })
  it('separates early plotted paths and both prism adjustments from unflagged survey dates', () => {
    expect(find('settlement.SM-27.history').points[0]).toMatchObject({
      day: dayNumber('2006-09-20'),
      flag: 'early-history',
    })
    expect(isoDay(first(settlement))).toBe('2009-05-11')
    expect(isoDay(first(prism))).toBe('2016-12-15')
    expect(read(prism, dayNumber('2025-01-24')).flag).toBe('adjusted-prism')
    expect(read(prism, dayNumber('2025-04-22')).flag).toBe('restored-prism')
    for (const s of data.series)
      for (const flag of new Set(s.points.map((p) => p.flag).filter(Boolean)))
        expect(Object.hasOwn(flagNotes, flag)).toBe(true)
  })
  it('does not use zero for a missing north–south prism component', () => {
    for (const date of ['2017-01-15', '2017-02-15']) {
      const value = read(prism, dayNumber(date), true)
      expect(value.b).toBeNull()
      expect(value.flag).toBe('incomplete-pair')
      expect(value.a).toBeLessThan(0)
      expect(read(prism, dayNumber(date) + 1, true).kind).toBe('unavailable')
    }
  })
  it('refuses mismatched or untrusted records', () => {
    const invalid = original()
    invalid.series = []
    expect(() => parseArchive(invalid)).toThrow(/no readings/)
    for (const [from, to] of [
      ['"unit":"in"', '"unit":"cm"'],
      ['"columns":["east","north"]', '"columns":["north","east"]'],
      ['2026-07-23', '2026-07-18'],
      ['"baseline":"2021-05-13"', '"baseline":"2021-05-10"'],
      ['"baseline":"plumb reference"', '"baseline":"May"'],
      ['"adjusted-prism"', '"alien"'],
      ['"2009-05-11"', '"2026-07-20"'],
      ['https://media.api.sf.gov/', 'https://example.org/'],
    ]) {
      const changed = raw.replace(from, to)
      expect(changed).not.toBe(raw)
      expect(() => parseArchive(JSON.parse(changed))).toThrow()
    }
    for (const value of [
      'http://media.api.sf.gov/documents/abc.pdf',
      'javascript:alert(1)',
      'https://media.api.sf.gov@localhost/documents/test.pdf',
      'https://media.api.sf.gov/documents/foo.pdf#page=1',
    ])
      expect(validPDF(value)).toBe(false)
    const wrong = sources()
    wrong.reports[0].sha256 = 'a'.repeat(64)
    expect(() => parseSources(wrong, data)).toThrow()
    const untrusted = sources()
    untrusted.references[0].url = 'javascript:alert(1)'
    expect(() => parseSources(untrusted, data)).toThrow()
  })
})

describe('calendar and playback', () => {
  it('uses UTC calendar dates with real leap days', () => {
    expect(dayNumber('2024-03-01') - dayNumber('2024-02-28')).toBe(2)
    expect(displayDate(dayNumber('2024-02-29'))).toBe('Feb 29, 2024')
    expect(validateDay('2024-02-29')).toBe(true)
    for (const d of ['2023-02-29', '2021-06-31', '2025-10-01T12:00Z', '', null, 0])
      expect(validateDay(d)).toBe(false)
  })
  it('makes older readings visible without inferring a reporting schedule', () => {
    const n = last(prism)
    expect(isStale(n, n + 120)).toBe(false)
    expect(isStale(n, n + 121)).toBe(true)
    expect(isStale(n, dayNumber(data.checked))).toBe(true)
  })
  it('stops at the endpoints, chooses the earlier date at ties and handles arbitrary days', () => {
    const points = prism.points
    expect(nearest(points, first(prism) - 100)).toBe(first(prism))
    expect(nearest(points, last(prism) + 2)).toBe(last(prism))
    expect(lowerBound(points, last(prism) + 1)).toBe(points.length)
    expect(adjacent(prism, first(prism), -1)).toBe(first(prism))
    expect(adjacent(prism, last(prism), 1)).toBe(last(prism))
    const sparse = [points[0], { ...points[1], day: first(prism) + 8 }]
    expect(nearest(sparse, first(prism) + 4)).toBe(first(prism))
    expect(nearest(sparse, first(prism) + 5)).toBe(first(prism) + 8)
    for (const s of data.series) {
      expect(s.points.every((p, i) => lowerBound(s.points, p.day) === i)).toBe(true)
      expect(s.points.every((p, i) => adjacent(s, p.day, 1) === (s.points[i + 1]?.day ?? last(s)))).toBe(
        true,
      )
    }
  })
  it('illustrates only bounded gaps without flags, missing components or extrapolation', () => {
    const fixture: Series = {
      ...prism,
      points: [
        { day: 0, a: -1, b: 1, flag: '' },
        { day: 10, a: -5, b: 3, flag: '' },
        { day: 10 + MAX_GAP, a: -6, b: -2, flag: '' },
        { day: 11 + 2 * MAX_GAP, a: -7, b: -3, flag: '' },
      ],
    }
    expect(read(fixture, 5).kind).toBe('unavailable')
    expect(read(fixture, 5, true)).toMatchObject({ a: -3, b: 2, kind: 'illustrated', gap: 10 })
    expect(read(fixture, 10, true).kind).toBe('observed')
    expect(read(fixture, 12, true).kind).toBe('illustrated')
    for (const day of [-1, MAX_GAP + 12, last(fixture) + 1])
      expect(read(fixture, day, true).kind).toBe('unavailable')
    fixture.points[1].flag = 'restored-prism'
    expect(read(fixture, 5, true).kind).toBe('unavailable')
    expect(read(fixture, 11, true).kind).toBe('unavailable')
  })
  it('moves the latest selection by method and otherwise keeps the day inside both records', () => {
    expect(moveSeries(prism, planar, base).day).toBe(last(planar))
    const selected = { ...base, day: dayNumber('2024-12-20') }
    expect(moveSeries(prism, planar, selected).day).toBe(selected.day)
    expect(moveSeries(prism, find('settlement.LE-24.history'), selected).day).toBe(
      dayNumber('2020-10-01'),
    )
  })
})

describe('presentation is separate from measurements', () => {
  it('round-trips all shared settings, including date-only selections', () => {
    expect(base.id).toBe(primaryId)
    expect(base.day).toBe(last(prism))
    const settings: Settings = {
      ...base,
      day: dayNumber('2017-02-15'),
      unit: 'cm',
      view: 'plan',
      roofScale: 10,
      settlementScale: 100,
      referenceOnly: true,
      cutaway: false,
      illustrate: true,
    }
    expect(loadSettings(data, linkTo(settings))).toEqual(settings)
    expect(
      loadSettings(data, '?date=2025-02-30&series=none&scale=-1&vertical=NaN&view=raw&unit=feet'),
    ).toEqual(base)
    expect(loadSettings(data, '?date=1992-01-01').day).toBe(first(prism))
    expect(loadSettings(data, '?date=2030-01-01').day).toBe(last(prism))
  })
  it('formats signs and source precision with exactly 2.54 cm per inch', () => {
    expect(converted(1, 'cm')).toBe(2.54)
    expect(valueText(-26.3, 'cm', 1)).toBe('−66.8')
    expect(valueText(11, 'in', 1, true)).toBe('+11.0')
    expect(valueText(1.46, 'cm', 2)).toBe('3.71')
    expect(valueText(null, 'cm', 1)).toBe('—')
    expect(angleLabel('x', -1)).toBe('West')
    expect(angleLabel('y', 1)).toBe('North')
    expect(angleLabel('x', 0)).toBe('East–west')
    expect(angleLabel('y', null)).toBe('North–south')
  })
  it('charts contain all real data and give positive-down different orientation', () => {
    for (const s of data.series) {
      for (const unit of ['cm', 'in'] as const) {
        const { y, labels } = scales(s, unit)
        expect(labels.length).toBeGreaterThanOrEqual(2)
        expect(labels.length).toBeLessThanOrEqual(5)
        expect(labels).toContain(0)
        expect(y(1) < y(0)).toBe(s.layer === 'roof')
        const plotted = s.points.flatMap((point) =>
          [point.a, point.b].filter((v): v is number => v !== null).map((v) => y(converted(v, unit))),
        )
        expect(Math.min(...plotted)).toBeGreaterThanOrEqual(-1e-14)
        expect(Math.max(...plotted)).toBeLessThanOrEqual(1 + 1e-14)
      }
    }
  })
})
