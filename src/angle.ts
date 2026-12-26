import type { Sample, Series } from './domain'
import study from '../data/study.json'

export const studyDOI = study.paper
// Stewart et al. (2023), pp. 10–11, Eqs. 1–2 and Fig. 12. Historical geometry only.
export const historicalHeightM = study.surveyHeightM
export const streetHeightM = study.streetHeightM

export function equivalentAngle(eastMm: number, northMm: number) {
  if (!Number.isFinite(eastMm) || !Number.isFinite(northMm)) return null
  const offsetMm = Math.hypot(eastMm, northMm)
  return { offsetMm, degrees: (Math.atan2(offsetMm, historicalHeightM * 1000) * 180) / Math.PI }
}

export function prismEquivalent(s: Series, sample: Sample) {
  if (
    s.id !== 'roof.prism.history' ||
    s.layer !== 'roof' ||
    s.method !== 'prism' ||
    s.reference !== 'history' ||
    s.baseline !== 'plumb reference' ||
    sample.kind !== 'observed' ||
    sample.flag ||
    sample.a === null ||
    sample.b === null
  )
    return null
  return equivalentAngle(sample.a * 25.4, sample.b * 25.4)
}
