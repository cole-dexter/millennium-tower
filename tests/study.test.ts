import { describe, it, expect } from 'vitest'
import { dayNumber, isoDay } from '../src/domain'
import { studyLayers, studyReading } from '../src/studyData'
import { openStudy } from '../src/studyReader'
import { sheets, sampleFiles } from './workbook'

describe('study schema and file gate', () => {
  it.each([false, true])('decodes explicit dates, Windows and Mac serials with date1904=%s', (old) => {
    const { roof, mat } = sheets(old)
    mat[10].A = '9/20/2006'
    const layers = studyLayers(roof, mat, old)
    expect(layers.map((l) => l.points.length)).toEqual([254, 171, 166, 187, 187, 187, 187])
    const [satellite, prism, planar, matAverage, core, other, last] = layers
    expect(
      [satellite, prism, planar].map((l) => l.points.filter((p) => p.a !== null && p.b !== null).length),
    ).toEqual([254, 169, 165])
    expect(matAverage.points.filter((p) => p.a !== null)).toHaveLength(165)
    expect(matAverage.points[0]).toEqual({ day: dayNumber('2006-09-20'), a: null, b: null })
    expect(studyReading(matAverage, dayNumber('2006-09-20'))).toBeUndefined()
    expect(studyReading(core, dayNumber('2006-09-20'))?.a).toBe(0)
    expect(isoDay(satellite.points[0].day!)).toBe('2009-05-10')
    expect(isoDay(satellite.points.at(-1)!.day!)).toBe('2017-03-01')
    expect(isoDay(prism.points.at(-1)!.day!)).toBe('2020-07-09')
    expect(isoDay(planar.points.at(-1)!.day!)).toBe('2020-07-09')
    expect(prism.points[1].a).toBeNull()
    expect(prism.points[1].b).toBe(0)
    expect(planar.points[3].b).toBeNull()
    expect(core.label).toBe('SM-27')
    expect(other.label).toBe('Column C')
    expect(last.label).toBe('LE-04')
    expect(last.source).toBe('Fig10 · BJ')
  })
  it('rejects silently reversed, duplicate, out of bounds or missing dates', () => {
    for (const invalid of ['2026-01-01', '2020-02-30', '01/45/2010', -123, NaN]) {
      const { roof, mat } = sheets()
      roof[11].I = invalid
      expect(() => studyLayers(roof, mat)).toThrow()
    }
    const { roof, mat } = sheets()
    roof[11].E = roof[10].E
    expect(() => studyLayers(roof, mat)).toThrow(/Duplicate/)
  })
  it('rejects changed endpoints, counts and incomplete pairs without inserting zeros', () => {
    const { roof, mat } = sheets()
    for (const [row, col] of [
      [180, 'A'],
      [175, 'E'],
    ] as const) {
      const original = roof[row][col]
      roof[row][col] = '2020-07-07'
      expect(() => studyLayers(roof, mat)).toThrow(/checkpoint/)
      roof[row][col] = original
    }
    mat[32].BK = 194
    expect(() => studyLayers(roof, mat)).toThrow(/checkpoint/)
    mat[32].BK = 194.158
    delete roof[10].K
    expect(() => studyLayers(roof, mat)).toThrow(/count/)
    roof[10].K = 0
    roof[14].B = NaN
    expect(() => studyLayers(roof, mat)).toThrow()
  })
  it('rejects an empty, unrelated or synthetic file before parsing any workbook contents', async () => {
    await expect(openStudy(new File([], 'empty.xlsx'))).rejects.toThrow(/original ASCE/)
    const { zip, book } = sampleFiles()
    for (const file of [zip, book]) {
      await expect(openStudy(new File([new Uint8Array(file)], 'GTENG-10244 Data.xlsx'))).rejects.toThrow(
        /does not match/,
      )
    }
  })
})
