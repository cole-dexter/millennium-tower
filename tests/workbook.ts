// Synthetic cells for parser tests only. Dates and constant placeholders between the
// reviewed checkpoints are deliberately unrelated to the building's measurements.
// No generated workbook or fixture digest is written to disk or used in the release.
import { strToU8, zipSync } from 'fflate'
import { dayNumber } from '../src/domain'
import type { StudyRows } from '../src/studyData'

export function sheets(date1904 = false) {
  const date = (iso: string) => dayNumber(iso) - dayNumber(date1904 ? '1904-01-01' : '1899-12-30')
  const roof: StudyRows = {},
    mat: StudyRows = { 9: { B: 'SM-27', BJ: 'LE04' } }
  for (let i = 0; i < 254; i++) {
    const row: StudyRows[number] = {
      I: i === 253 ? '2017-03-01' : date('2009-05-10') + i,
      J: i === 253 ? -315.179 : 10,
      K: i === 253 ? 154.883 : 20,
    }
    if (i < 171) {
      row.A = i === 170 ? date('2020-07-07') : date('2016-12-15') + i
      if (i !== 1) row.B = i === 170 ? -414.417 : 1
      if (i !== 3) row.C = i === 170 ? 170.408 : 0
    }
    if (i < 166) {
      row.E = i === 165 ? date('2020-07-09') : date('2009-05-11') + i
      row.F = i === 165 ? -409.643 : 5
      row.G = i === 165 ? 178.669 : i === 3 ? '#N/A' : 0
    }
    roof[10 + i] = row
    if (i < 187) {
      const mark: StudyRows[number] = {
        A:
          i < 22 ? date('2006-09-20') + i : i === 186 ? date('2020-07-09') : date('2009-05-11') + i - 22,
        B: i,
        BJ: 40,
      }
      if (i >= 22) mark.BK = i === 22 ? 194.158 : i === 186 ? 400.604 : 1
      if (i === 185) mark.C = 50
      mat[i + 10] = mark
    }
  }
  return { roof, mat }
}

// Only Office XML elements used by the reader are needed here. Include numeric
// serials, ISO dates, shared and inline strings, a missing value, a cached formula,
// and a worksheet outside the allowed set which must never be parsed.
export function sampleFiles() {
  const { roof, mat } = sheets()
  function worksheet(rows: StudyRows) {
    const body = Object.entries(rows)
      .map(
        ([n, row]) =>
          '<row r="' +
          n +
          '">' +
          Object.entries(row)
            .map(([col, v]) => {
              const ref = '<c r="' + col + n + '"'
              if (v === 'SM-27') return ref + ' t="s"><v>0</v></c>'
              if (v === 'LE04') return ref + ' t="inlineStr"><is><t>LE04</t></is></c>'
              if (v === '#N/A') return ref + ' t="e"><v>#N/A</v></c>'
              if (typeof v === 'string') return ref + ' t="d"><v>' + v + 'T00:00:00</v></c>'
              return ref + '>' + (col === 'BK' ? '<f>NA()</f>' : '') + '<v>' + v + '</v></c>'
            })
            .join('') +
          '</row>',
      )
      .join('')
    return strToU8(
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' +
        body +
        '</sheetData></worksheet>',
    )
  }
  const book = zipSync({
    'xl/workbook.xml': strToU8(
      '<workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Fig. 10" r:id="rId2"/><sheet name="Fig12,13" r:id="rId5"/></sheets></workbook>',
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      '<Relationships><Relationship Id="rId2" Target="/xl/worksheets/sheet2.xml"/><Relationship Id="rId5" Target="worksheets/sheet5.xml"/></Relationships>',
    ),
    'xl/sharedStrings.xml': strToU8('<sst><si><r><t>SM-</t></r><r><t>27</t></r></si></sst>'),
    'xl/worksheets/sheet1.xml': strToU8('<!DOCTYPE irrelevant>'),
    'xl/worksheets/sheet2.xml': worksheet(mat),
    'xl/worksheets/sheet5.xml': worksheet(roof),
  })
  const zip = zipSync({ 'fixture/GTENG-10244 Data.xlsx': book, 'unrelated.txt': strToU8('ignored') })
  return { book: Buffer.from(book), zip: Buffer.from(zip) }
}
