// Dates are integer UTC calendar days. No local time zone may move a survey.
const DAY = 86_400_000
export const dayNumber = (iso: string) => Date.parse(iso + 'T00:00:00Z') / DAY
export const isoDay = (day: number) => new Date(day * DAY).toISOString().slice(0, 10)
export const yearOf = (day: number) => new Date(day * DAY).getUTCFullYear()
const short = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})
const long = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})
export const displayDate = (d: number | string, full = false) =>
  (full ? long : short).format((typeof d === 'number' ? d : dayNumber(d)) * DAY)
export const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x))
export const today = () => Math.floor(Date.now() / DAY)
export const MAX_GAP = 45
// A display policy for an aging snapshot, not a city reporting interval.
export const isStale = (latest: number, now = today()) => now - latest > 120
export const validateDay = (value: unknown): value is string =>
  typeof value === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isInteger(dayNumber(value)) &&
  value === isoDay(dayNumber(value))

export type Unit = 'in' | 'cm'
export type Layer = 'roof' | 'settlement'
export type Method = 'prism' | 'planar' | 'marker'
export type Reference = 'history' | 'retrofit'
export type View = 'orbit' | 'ew' | 'ns' | 'plan'
export interface Report {
  number: number
  cityId: number
  url: string
  supplements: string[]
  cityPublished?: string
  retrieved?: string
  issued?: string
  asOf?: string
  sha256?: string
  bytes?: number
  pages?: number
  caution?: string
}
type Source = Required<Pick<Report, 'number' | 'url' | 'issued' | 'asOf' | 'sha256' | 'retrieved'>>
export interface Sources {
  index: string
  checked: string
  publisher: string
  preparedBy: string
  reports: Report[]
  references: { key: string; url: string; name: string; use: string }[]
}
export interface Point {
  day: number
  a: number | null
  b: number | null
  flag: string
}
export interface Series {
  id: string
  layer: Layer
  method: Method
  marker: string | null
  reference: Reference
  baseline: string
  figure: string
  page: number
  decimals: number
  error: number
  points: Point[]
}
export type LocationMap = Record<string, [number, number]>
export interface Archive {
  source: Source
  checked: string
  latestListed: number
  locations: LocationMap
  series: Series[]
}
export type Sample = Point & { kind: 'observed' | 'illustrated' | 'unavailable'; gap?: number }
export const SCALES = [1, 10, 25, 50] as const
export const VERTICAL = [1, 10, 25, 50, 100] as const
export const VIEWS = ['orbit', 'ew', 'ns', 'plan'] as const
export const primaryId = 'roof.prism.history'
export const studyTargets = {
  // The planar timeline spans the satellite period. The two methods stay separate.
  satellite: 'roof.planar.history',
  prism: primaryId,
  planar: 'roof.planar.history',
  settlement: 'settlement.planar.history',
} as const
export type StudyKey = keyof typeof studyTargets

export const first = (s: Series) => s.points[0].day
export const last = (s: Series) => s.points[s.points.length - 1].day
export const converted = (v: number, unit: Unit) => (unit === 'in' ? v : v * 2.54)
export function valueText(v: number | null, unit: Unit, decimals: number, signed = false) {
  if (v === null) return '—'
  const x = converted(v, unit)
  return (signed && x > 0 ? '+' : '') + x.toFixed(decimals).replace('-', '−')
}
export const angleLabel = (axis: 'x' | 'y', v: number | null) =>
  v === null || v === 0
    ? axis === 'x'
      ? 'East–west'
      : 'North–south'
    : axis === 'x'
      ? v < 0
        ? 'West'
        : 'East'
      : v < 0
        ? 'South'
        : 'North'
export const methodLabel = (s: Series) =>
  s.marker ??
  (s.method === 'prism' ? 'Prism survey' : s.layer === 'roof' ? 'Planar estimate' : 'Planar average')
export const referenceLabel = (s: Series) =>
  s.reference === 'history' ? (s.layer === 'roof' ? 'From plumb' : 'Historical datum') : 'Since May 2021'
export const referenceDetail = (s: Series) =>
  s.reference === 'retrofit'
    ? 'Change since ' + displayDate(s.baseline)
    : s.layer === 'roof'
      ? 'Offset from a plumb reference'
      : 'Settlement on the historical datum'

export function requireValue(ok: unknown, message = 'Unexpected survey data.'): asserts ok {
  if (!ok) throw new Error(message)
}
const measurement = (n: unknown): n is number | null =>
  n === null || (typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 50)
export const validPDF = (url: unknown) =>
  typeof url === 'string' && /^https:\/\/media\.api\.sf\.gov\/documents\/[a-zA-Z0-9_.-]+\.pdf$/.test(url)

interface DiskArchive extends Omit<Archive, 'series'> {
  version: number
  unit: string
  quality: string
  datePrecision: string
  series: (Omit<Series, 'points'> & { rows: unknown[][]; columns: string[] })[]
}

export function parseArchive(payload: unknown): Archive {
  const data = payload as DiskArchive
  requireValue(data?.version === 1 && data.unit === 'in' && Array.isArray(data.series))
  requireValue(data.series.length > 0, 'The archive contains no readings.')
  requireValue(
    validPDF(data.source?.url) &&
      validateDay(data.checked) &&
      validateDay(data.source.issued) &&
      validateDay(data.source.asOf),
  )
  requireValue(
    validateDay(data.source.retrieved) &&
      data.source.asOf <= data.source.issued &&
      data.source.issued <= data.source.retrieved &&
      data.source.retrieved <= data.checked &&
      /^[a-f0-9]{64}$/.test(data.source.sha256),
  )
  requireValue(
    Number.isInteger(data.source.number) &&
      data.source.number > 0 &&
      Number.isInteger(data.latestListed) &&
      data.latestListed >= data.source.number,
  )
  requireValue(
    data.quality === 'approximate · digitized PDF vector' &&
      data.datePrecision === 'nearest plotted day',
  )
  const seen = new Set<string>()
  for (const [id, coords] of Object.entries(data.locations)) {
    requireValue(
      /^(?:SM|LE)-\d{2}$/.test(id) &&
        Array.isArray(coords) &&
        coords.length === 2 &&
        coords.every((c) => Number.isFinite(c) && c >= 0 && c <= 1),
    )
  }
  const series = data.series.map(({ rows, ...s }) => {
    const roof = s.layer === 'roof',
      relative = s.reference === 'retrofit'
    const id = [s.layer, s.marker ?? s.method, s.reference].join('.')
    requireValue(s.id === id && !seen.has(id) && ['history', 'retrofit'].includes(s.reference))
    requireValue(
      roof
        ? ['prism', 'planar'].includes(s.method)
        : s.layer === 'settlement' && ['planar', 'marker'].includes(s.method),
    )
    requireValue(
      s.method === 'marker' ? s.marker && Object.hasOwn(data.locations, s.marker) : s.marker === null,
    )
    requireValue(
      s.figure === (roof ? (relative ? '06' : '05') : relative ? '03' : '02') &&
        Number.isInteger(s.page) &&
        s.page > 0 &&
        [1, 2].includes(s.decimals) &&
        Number.isFinite(s.error) &&
        s.error > 0,
    )
    requireValue(
      Array.isArray(s.columns) && JSON.stringify(s.columns) === (roof ? '["east","north"]' : '["down"]'),
    )
    if (!relative)
      requireValue(s.baseline === (roof ? 'plumb reference' : 'historical datum of Figure 02'))
    if (relative) requireValue(s.baseline === (s.method === 'prism' ? '2021-05-13' : '2021-05-10'))
    seen.add(id)
    requireValue(Array.isArray(rows) && rows.length)
    let previous = -Infinity
    const points = rows.map((row) => {
      const [date, a] = row,
        b = roof ? row[2] : null,
        flag = row.at(-1)
      requireValue(row.length === (roof ? 4 : 3) && validateDay(date) && date <= data.source.asOf)
      requireValue(
        measurement(a) && measurement(b) && (a !== null || b !== null) && typeof flag === 'string',
      )
      requireValue(!flag || Object.hasOwn(flagNotes, flag))
      requireValue(
        roof && (a === null || b === null) ? flag === 'incomplete-pair' : flag !== 'incomplete-pair',
      )
      const day = dayNumber(date)
      requireValue(day > previous, 'Duplicate or unsorted observations.')
      previous = day
      return { day, a, b, flag }
    })
    if (relative)
      requireValue(
        points[0].day === dayNumber(s.baseline) && points[0].a === 0 && (!roof || points[0].b === 0),
      )
    return { ...s, points }
  })
  for (const id of [
    primaryId,
    'roof.planar.history',
    'settlement.planar.history',
    'roof.prism.retrofit',
    'roof.planar.retrofit',
    'settlement.planar.retrofit',
  ])
    requireValue(seen.has(id))
  for (const id of Object.keys(data.locations)) requireValue(seen.has('settlement.' + id + '.history'))
  return {
    series,
    checked: data.checked,
    source: data.source,
    latestListed: data.latestListed,
    locations: data.locations,
  }
}

// Lower bound is shared by playback, date input, chart and marker map.
export function lowerBound(points: Point[], day: number) {
  let low = 0,
    high = points.length
  while (low < high) {
    const mid = (low + high) >>> 1
    if (points[mid].day < day) low = mid + 1
    else high = mid
  }
  return low
}
export function nearest(points: Point[], day: number) {
  const i = lowerBound(points, day)
  if (i === 0) return points[0].day
  if (i === points.length) return points.at(-1)!.day
  return (day - points[i - 1].day <= points[i].day - day ? points[i - 1] : points[i]).day
}
export function adjacent(s: Series, day: number, direction: number) {
  const i = lowerBound(s.points, day)
  return s.points[
    clamp(i + (direction < 0 ? -1 : s.points[i]?.day === day ? 1 : 0), 0, s.points.length - 1)
  ].day
}

export function read(s: Series, day: number, illustrate = false): Sample {
  const i = lowerBound(s.points, day)
  const a = s.points[i - 1],
    b = s.points[i]
  if (b?.day === day) return { ...b, kind: 'observed' }
  const blank: Sample = { day, a: null, b: null, flag: '', kind: 'unavailable' }
  if (!a || !b) return blank
  const gap = b.day - a.day
  if (
    !illustrate ||
    gap > MAX_GAP ||
    a.flag ||
    b.flag ||
    a.a === null ||
    b.a === null ||
    (s.layer === 'roof' && (a.b === null || b.b === null))
  )
    return { ...blank, gap }
  const t = (day - a.day) / gap
  return {
    day,
    kind: 'illustrated',
    flag: '',
    gap,
    a: a.a + t * (b.a - a.a),
    b: a.b === null || b.b === null ? null : a.b + t * (b.b - a.b),
  }
}

export interface Settings {
  id: string
  day: number
  unit: Unit
  view: View
  roofScale: number
  settlementScale: number
  illustrate: boolean
  referenceOnly: boolean
  cutaway: boolean
  study?: StudyKey
}
export function loadSettings(data: Archive, query: string): Settings {
  const q = new URLSearchParams(query)
  const s =
    data.series.find((s) => s.id === q.get('series')) ?? data.series.find((s) => s.id === primaryId)!
  const requested = q.get('date')
  const day = validateDay(requested) ? dayNumber(requested) : last(s)
  const scale = Number(q.get('scale')),
    vertical = Number(q.get('vertical'))
  const view = VIEWS.find((v) => v === q.get('view')) ?? 'orbit'
  const study = (Object.keys(studyTargets) as StudyKey[]).find(
    (k) => k === q.get('study') && s.id === studyTargets[k],
  )
  return {
    id: s.id,
    day: clamp(day, first(s), last(s)),
    view,
    unit: q.get('unit') === 'cm' ? 'cm' : 'in',
    roofScale: SCALES.find((n) => n === scale) ?? 50,
    settlementScale: VERTICAL.find((n) => n === vertical) ?? 25,
    illustrate: !study && q.get('between') === '1',
    referenceOnly: q.get('reference') === '1',
    cutaway: q.get('cutaway') !== '0',
    study,
  }
}
export function linkTo(settings: Settings) {
  const { id, day, view, unit, roofScale, settlementScale, illustrate, referenceOnly, cutaway } =
    settings
  const q = new URLSearchParams({ series: id, date: isoDay(day) })
  if (view !== 'orbit') q.set('view', view)
  if (unit !== 'in') q.set('unit', unit)
  if (roofScale !== 50) q.set('scale', String(roofScale))
  if (settlementScale !== 25) q.set('vertical', String(settlementScale))
  if (illustrate) q.set('between', '1')
  if (referenceOnly) q.set('reference', '1')
  if (!cutaway) q.set('cutaway', '0')
  if (settings.study && studyTargets[settings.study] === id) q.set('study', settings.study)
  return '?' + q
}
export function moveSeries(old: Series, target: Series, settings: Settings): Settings {
  const day =
    settings.day === last(old) ? last(target) : clamp(settings.day, first(target), last(target))
  return { ...settings, id: target.id, day, referenceOnly: false }
}
export const milestones = [
  {
    day: '2021-05-12',
    label: 'Construction begins',
    text: 'Production pile work starts. The marker and prism baselines fall on May 10 and May 13.',
  },
  {
    day: '2023-01-23',
    label: 'First load transfer',
    text: 'January 23–27 · The first stage begins along Mission Street.',
  },
  {
    day: '2023-06-10',
    label: 'Second load transfer',
    text: 'June 10–14 · The Fremont Street pile load cells join the record.',
  },
  {
    day: '2023-06-15',
    label: 'Third load transfer',
    text: 'June 15–19 · The final jacking stage ends on June 19.',
  },
  {
    day: '2023-08-03',
    label: 'Substantial completion',
    text: 'Slate marks the substantial completion of construction. Monitoring continues under the permit.',
  },
]
export const flagNotes: Record<string, string> = {
  'adjusted-prism':
    'Prism N-M-02 moved. The January 2025 survey includes an adjustment by Guida (Report 137).',
  'restored-prism': 'Prism N-M-02 was restored April 2, before this survey cycle (Report 138).',
  'incomplete-pair': 'No north–south vertex for this date. A roof vector needs both components.',
  'early-history':
    'This early section of the SM-27 path predates the B1 marker campaign. Its physical instrument is unconfirmed.',
}
