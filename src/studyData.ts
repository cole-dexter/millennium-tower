import study from '../data/study.json'
import { dayNumber, isoDay, validateDay, requireValue, read, valueText, angleLabel } from './domain'
import type { Archive, Sample, Unit, StudyKey } from './domain'

export type StudyPoint = { day: number | null; a: number | null; b: number | null }
export type StudyLayer = {
  id: string
  label: string
  source: string
  official: string | null
  points: StudyPoint[]
}
export type StudyRows = Record<number, Record<string, string | number>>
export const labels = {
  satellite: 'Satellite',
  prism: 'Exterior survey',
  planar: 'Planar roof',
  settlement: 'Settlement',
}
export const officialIds = {
  satellite: null,
  prism: 'roof.prism.history',
  planar: 'roof.planar.history',
  settlement: 'settlement.planar.history',
}
export const isRoof = (id: string) => ['prism', 'planar', 'satellite'].includes(id)
export const isStudyKey = (id: string): id is StudyKey => Object.hasOwn(study.series, id)
export const studyKeys = Object.keys(study.series) as StudyKey[]

export function layer(id: StudyKey, points: StudyPoint[]): StudyLayer {
  const spec = study.series[id]
  return {
    id,
    label: labels[id],
    source: spec.sheet + ' · ' + spec.columns,
    official: officialIds[id],
    points,
  }
}
export const checkpoints = studyKeys.map((id) =>
  layer(
    id,
    study.series[id].checkpoints.map(([date, a, b]) => ({
      day: typeof date === 'string' ? dayNumber(date) : null,
      a: typeof a === 'number' ? a : null,
      b: typeof b === 'number' ? b : null,
    })),
  ),
)

export function studyReading(layer: StudyLayer | undefined, day: number): Sample | undefined {
  const p = layer?.points.find((v) => v.day === day)
  if (!p || (p.a === null && p.b === null)) return
  return {
    day,
    kind: 'observed',
    flag: '',
    a: p.a === null ? null : p.a / 25.4,
    b: p.b === null ? null : p.b / 25.4,
  }
}

export function studyText(p: Pick<Sample, 'a' | 'b'>, roof: boolean, unit: Unit) {
  function part(value: number | null, axis: 'x' | 'y' | 'z') {
    if (value === null)
      return (axis === 'x' ? 'E–W' : axis === 'y' ? 'N–S' : 'Vertical') + ' unavailable'
    const direction = axis === 'z' ? (value < 0 ? 'up' : 'down') : angleLabel(axis, value).toLowerCase()
    return valueText(Math.abs(value), unit, 1) + ' ' + unit + ' ' + direction
  }
  return roof ? part(p.a, 'x') + ' · ' + part(p.b, 'y') : part(p.a, 'z')
}

function number(value: unknown): number | null {
  if (value == null || value === '' || value === '-' || value === '—' || value === '#N/A') return null
  requireValue(typeof value === 'number' && Number.isFinite(value) && Math.abs(value) < 1500)
  return value
}

function dateCell(value: string | number | undefined) {
  if (typeof value !== 'string' || validateDay(value)) return value
  const parts = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value)
  if (!parts) return
  const iso = [parts[3], parts[1].padStart(2, '0'), parts[2].padStart(2, '0')].join('-')
  requireValue(validateDay(iso), 'Invalid workbook date')
  return iso
}

function excelDate(value: string | number, date1904: boolean) {
  const day =
    typeof value === 'number'
      ? dayNumber(date1904 ? '1904-01-01' : '1899-12-30') + Math.floor(value)
      : validateDay(value)
        ? dayNumber(value)
        : NaN
  requireValue(Number.isInteger(day) && day >= dayNumber('2006-01-01') && day < dayNumber('2020-08-01'))
  return day
}

function readColumns(sheet: StudyRows, dateCol: string, a: string, b: string | null, date1904: boolean) {
  const points: StudyPoint[] = []
  for (const [rowNumber, row] of Object.entries(sheet)) {
    if (Number(rowNumber) < 10) continue
    const date = dateCell(row[dateCol])
    if (date == null) continue
    const day = excelDate(date, date1904)
    requireValue(!points.length || points.at(-1)!.day! < day, 'Duplicate or reversed study dates')
    points.push({ day, a: number(row[a]), b: b ? number(row[b]) : null })
  }
  return points
}

// Cached cells only. A date with a missing component stays in its own series.
// The column identifier is kept even for headings without a confirmed marker ID.
function markerLayers(sheet: StudyRows, date1904: boolean): StudyLayer[] {
  const layers: StudyLayer[] = []
  for (let n = 2; n <= 62; n++) {
    const col =
      (n > 26 ? String.fromCharCode(64 + Math.floor((n - 1) / 26)) : '') +
      String.fromCharCode(65 + ((n - 1) % 26))
    const headers = Array.from({ length: 9 }, (_, i) => String(sheet[9 - i]?.[col] ?? '')).join(' ')
    const marker = /\b(SM|LE)[- ]?0?(\d{1,2})\b/i.exec(headers)
    const title = marker ? marker[1].toUpperCase() + '-' + marker[2].padStart(2, '0') : 'Column ' + col
    const points = readColumns(sheet, 'A', col, null, date1904)
    if (points.some((p) => p.a !== null))
      layers.push({
        id: 'marker.' + col,
        label: title,
        source: 'Fig10 · ' + col,
        official: null,
        points,
      })
  }
  return layers
}

export function studyLayers(roof: StudyRows, mat: StudyRows, date1904 = false) {
  const layers = studyKeys.map((id) => {
    const [d, x, y] =
      id === 'satellite'
        ? ['I', 'J', 'K']
        : id === 'prism'
          ? ['A', 'B', 'C']
          : id === 'planar'
            ? ['E', 'F', 'G']
            : ['A', 'BK', null]
    const spec = study.series[id]
    const points = readColumns(id === 'settlement' ? mat : roof, d, x!, y, date1904)
    requireValue(points.length === spec.rows, 'Unexpected date count in ' + id)
    if (id === 'settlement') {
      requireValue(
        isoDay(points[0].day!) === study.figure10.first &&
          isoDay(points.at(-1)!.day!) === study.figure10.last,
      )
    }
    if (id === 'satellite') requireValue(isoDay(points[0].day!) === study.series.satellite.first)
    const complete = points.filter((p) => p.a !== null && (!isRoof(id) || p.b !== null))
    requireValue(complete.length === spec.complete, 'Unexpected pair count in ' + id)
    for (const expected of checkpoints.find((l) => l.id === id)!.points) {
      const actual =
        expected.day === null || id === 'satellite'
          ? complete.at(-1)
          : complete.find((p) => p.day === expected.day)
      const matches = (x: number | null, y: number | null) =>
        x === null || y === null ? x === y : Math.abs(x - y) < 0.001
      requireValue(
        actual &&
          (expected.day === null || actual.day === expected.day) &&
          matches(actual.a, expected.a) &&
          matches(actual.b, expected.b),
        'Unexpected study checkpoint',
      )
    }
    if (id === 'settlement')
      requireValue(
        complete[0].day === checkpoints.find((l) => l.id === id)!.points[0].day,
        'Unexpected first average date',
      )
    return layer(id, points)
  })
  return [...layers, ...markerLayers(mat, date1904)]
}

export function overlap(source: StudyLayer, data: Archive) {
  const series = data.series.find((s) => s.id === source.official)
  if (!series) return null
  let within = 0,
    compared = 0,
    maxIn = 0
  const outside = new Set<number>()
  for (const { day, a, b } of source.points) {
    if (day === null) continue
    const official = read(series, day)
    if (official.kind !== 'observed') continue
    for (const [mm, inches] of [
      [a, official.a],
      [b, official.b],
    ]) {
      if (mm === null || inches === null) continue
      const difference = Math.abs(mm / 25.4 - inches)
      compared++
      if (difference <= study.review.toleranceIn + 1e-9) within++
      else outside.add(day)
      maxIn = Math.max(maxIn, difference)
    }
  }
  return { compared, within, maxIn, outside }
}
