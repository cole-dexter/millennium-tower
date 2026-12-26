import accepted from '../data/accepted.json'
import { dayNumber, isStale, last, read, validPDF, validateDay, valueText } from './domain'
import type { Archive, Sources, Unit } from './domain'

type Document = Pick<Archive['source'], 'number' | 'issued' | 'asOf' | 'url' | 'sha256'>
export interface Endpoint {
  id: string
  method: string
  baseline: string
  columns: string[]
  figure: string
  page: number
  error: number
  decimals: number
  day: string
  values: (number | null)[]
  flag: string
  historySha256: string
}
type Snapshot = { source: Document; rawSha256: string; series: Endpoint[] }
export interface ReleasePair {
  version: number
  unit: string
  axes: string
  previous: Snapshot
  current: Snapshot
  revised: string[]
}
export const comparisons = [
  { id: 'roof.prism.history', label: 'Prism survey', short: 'Prism' },
  { id: 'roof.planar.history', label: 'Planar roof estimate', short: 'Planar roof' },
  { id: 'settlement.planar.retrofit', label: 'Average settlement', short: 'Settlement' },
  { id: 'settlement.planar.history', label: 'Historical settlement', short: 'Historical' },
] as const

export type Change = { axis: string; delta: number; allowance: number; resolved: boolean }
export type Comparison =
  | { status: 'comparable'; before: Endpoint; after: Endpoint; changes: Change[] }
  | {
      status:
        | 'No new sample'
        | 'Revised history'
        | 'Incompatible series'
        | 'Missing reading'
        | 'Flagged reading'
        | 'Conflicting values'
        | 'Unverified source'
    }

const validDoc = (d: Document) =>
  d &&
  Number.isInteger(d.number) &&
  d.number > 0 &&
  validPDF(d.url) &&
  /^[a-f0-9]{64}$/.test(d.sha256) &&
  validateDay(d.issued) &&
  validateDay(d.asOf) &&
  d.issued >= d.asOf
const sameDoc = (a: Document, b?: Partial<Document>) =>
  !!b &&
  a.sha256 === b.sha256 &&
  a.number === b.number &&
  a.url === b.url &&
  a.asOf === b.asOf &&
  a.issued === b.issued

function compare(id: string, pair: ReleasePair, archive: Archive): Comparison {
  const [old, latest] = [pair.previous, pair.current].map((snap) =>
    snap.series.filter((s) => s.id === id),
  )
  if (!old.length || !latest.length) return { status: 'Missing reading' }
  if (old.length !== 1 || latest.length !== 1) return { status: 'Conflicting values' }
  const before = old[0],
    after = latest[0]
  const matching = archive.series.filter((row) => row.id === id)
  if (!matching.length || !matching[0].points.length) return { status: 'Missing reading' }
  if (matching.length > 1) return { status: 'Conflicting values' }
  const s = matching[0]
  const axes = s.layer === 'roof' ? ['east', 'north'] : ['down']
  const complete = (values: Endpoint['values']): values is number[] =>
    Array.isArray(values) &&
    values.length === axes.length &&
    values.every((v) => v !== null && Number.isFinite(v))
  if (!complete(before.values) || !complete(after.values)) return { status: 'Missing reading' }
  const firstValues = before.values,
    lastValues = after.values
  for (const [endpoint, report] of [
    [before, pair.previous],
    [after, pair.current],
  ] as const) {
    if (
      endpoint.method !== s.method ||
      endpoint.baseline !== s.baseline ||
      endpoint.figure !== s.figure ||
      endpoint.error !== s.error ||
      endpoint.decimals !== s.decimals ||
      JSON.stringify(endpoint.columns) !== JSON.stringify(axes) ||
      !Number.isInteger(endpoint.page) ||
      endpoint.page < 1 ||
      !Number.isFinite(endpoint.error) ||
      endpoint.error <= 0
    )
      return { status: 'Incompatible series' }
    if (!validateDay(endpoint.day) || endpoint.day > report.source.asOf)
      return { status: 'Missing reading' }
    if (endpoint.flag !== '') return { status: 'Flagged reading' }
  }
  if (pair.revised.includes(id)) return { status: 'Revised history' }
  if (after.day < before.day || dayNumber(after.day) !== last(s) || after.page !== s.page)
    return { status: 'Conflicting values' }
  for (const endpoint of [before, after]) {
    const row = read(s, dayNumber(endpoint.day))
    if (
      row.kind !== 'observed' ||
      row.flag !== endpoint.flag ||
      !endpoint.values.every((v, i) => v === (i === 0 ? row.a : row.b))
    )
      return { status: 'Conflicting values' }
  }
  if (after.day === before.day) return { status: 'No new sample' }
  // Subtract comparable, released readings only. The sum is a conservative chart allowance,
  // not a confidence interval or an assessment of physical instrument accuracy.
  const allowance = before.error + after.error
  const changes = axes.map((axis, i) => {
    const delta = Number((lastValues[i] - firstValues[i]).toFixed(after.decimals))
    return { axis, delta, allowance, resolved: Math.abs(delta) > allowance + 1e-9 }
  })
  return { status: 'comparable', before, after, changes }
}

export function reportChanges(
  data: Archive,
  sources: Sources | null,
  pair: ReleasePair = accepted,
  now?: number,
) {
  const a = pair.previous.source,
    b = pair.current.source
  const verified =
    sources?.checked === data.checked &&
    Array.isArray(pair.revised) &&
    Array.isArray(pair.previous.series) &&
    Array.isArray(pair.current.series) &&
    pair.version === 1 &&
    pair.unit === 'in' &&
    pair.axes === 'project east, project north, down' &&
    validDoc(a) &&
    validDoc(b) &&
    a.number < b.number &&
    a.issued <= b.issued &&
    a.asOf <= b.asOf &&
    a.url !== b.url &&
    a.sha256 !== b.sha256 &&
    sameDoc(b, data.source) &&
    [a, b].every((doc) => {
      const matching = sources?.reports.filter((r) => r.number === doc.number)
      return matching?.length === 1 && sameDoc(doc, matching[0])
    })
  const rows = comparisons.map(({ id, label, short }) => {
    const result: Comparison = verified ? compare(id, pair, data) : { status: 'Unverified source' }
    return { id, label, short, result }
  })
  return {
    rows,
    verified,
    previous: a,
    current: b,
    pending: data.latestListed > b.number,
    stale: rows.some(
      ({ result }) => result.status === 'comparable' && isStale(dayNumber(result.after.day), now),
    ),
  }
}
export type Changes = ReturnType<typeof reportChanges>

export function movement(d: Change, unit: Unit, decimals: number) {
  const direction =
    d.axis === 'down'
      ? d.delta > 0
        ? 'down'
        : 'up'
      : d.axis === 'east'
        ? d.delta > 0
          ? 'east'
          : 'west'
        : d.delta > 0
          ? 'north'
          : 'south'
  return d.delta === 0
    ? 'Same rounded value'
    : valueText(Math.abs(d.delta), unit, decimals) + ' ' + unit + ' ' + direction
}

export function headline(row: Comparison, unit: Unit) {
  if (row.status !== 'comparable') return row.status
  const resolved = row.changes.filter((c) => c.resolved)
  return resolved.length
    ? '≈ ' + resolved.map((d) => movement(d, unit, row.after.decimals)).join(' · ')
    : 'Within allowance'
}
