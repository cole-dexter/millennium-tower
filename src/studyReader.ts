import { unzipSync, strFromU8 } from 'fflate'
import study from '../data/study.json'
import { requireValue } from './domain'
import { studyLayers } from './studyData'
import type { StudyRows } from './studyData'

const MIB = 1024 * 1024
async function hash(data: Uint8Array) {
  const bytes = await crypto.subtle.digest('SHA-256', new Uint8Array(data))
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('')
}

function extract(data: Uint8Array, matches: (name: string) => boolean) {
  let remaining = 64 * MIB
  return unzipSync(data, {
    filter: (f) => {
      if (!matches(f.name)) return false
      remaining -= f.originalSize
      requireValue(remaining >= 0 && f.originalSize <= 32 * MIB)
      return true
    },
  })
}

function xml(data: Uint8Array) {
  const text = strFromU8(data)
  requireValue(!/<!DOCTYPE|<!ENTITY/i.test(text))
  const doc = new DOMParser().parseFromString(text, 'application/xml')
  requireValue(!doc.getElementsByTagName('parsererror').length)
  return doc
}
function elements(parent: Document | Element, tag: string) {
  return Array.from(parent.getElementsByTagNameNS('*', tag))
}

function rows(doc: Document, shared: string[]): StudyRows {
  const sheet: StudyRows = {}
  for (const cell of elements(doc, 'c')) {
    const pos = /^([A-Z]+)(\d+)$/.exec(cell.getAttribute('r') ?? '')
    if (!pos) continue
    const row = Number(pos[2])
    const type = cell.getAttribute('t')
    const value = elements(cell, 'v')[0]?.textContent?.trim()
    if (!value && type !== 'inlineStr') continue
    const content =
      type === 'inlineStr'
        ? elements(cell, 't')
            .map((t) => t.textContent)
            .join('')
        : type === 's'
          ? shared[Number(value)]
          : type === 'e'
            ? '#N/A'
            : type === 'd'
              ? value!.slice(0, 10)
              : !type || type === 'n'
                ? Number(value)
                : value!
    if (content === undefined) continue
    sheet[row] ??= {}
    requireValue(!Object.hasOwn(sheet[row], pos[1]))
    sheet[row][pos[1]] = content
  }
  return sheet
}

// The caller verifies the complete publisher file before any ZIP or XML processing.
// Only the two named worksheets and text lookups are read. Never evaluate formulas,
// run workbook code, resolve external links or send the file anywhere.
export function decodeWorkbook(data: Uint8Array) {
  const index = extract(data, (n) =>
    ['xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/sharedStrings.xml'].includes(n),
  )
  const book = xml(index['xl/workbook.xml'])
  const links = elements(xml(index['xl/_rels/workbook.xml.rels']), 'Relationship')
  const shared = index['xl/sharedStrings.xml']
    ? elements(xml(index['xl/sharedStrings.xml']), 'si').map((el) =>
        elements(el, 't')
          .map((t) => t.textContent)
          .join(''),
      )
    : []
  const date1904 = ['true', '1'].includes(
    elements(book, 'workbookPr')[0]?.getAttribute('date1904') ?? '',
  )
  function path(name: string) {
    const target = elements(book, 'sheet').find(
      (s) => s.getAttribute('name')?.replace(/[.\s]/g, '').toLowerCase() === name,
    )
    const id = target?.getAttribute('r:id')
    const link = links.find((r) => r.getAttribute('Id') === id)
    const filename = link?.getAttribute('Target')?.replace(/^\/?xl\//, '')
    requireValue(
      filename &&
        /^worksheets\/sheet\d+\.xml$/.test(filename) &&
        (!link?.hasAttribute('TargetMode') || link?.getAttribute('TargetMode') === 'Internal'),
    )
    return 'xl/' + filename
  }
  const roof = path('fig12,13'),
    mat = path('fig10')
  const files = extract(data, (n) => n === roof || n === mat)
  return studyLayers(rows(xml(files[roof]), shared), rows(xml(files[mat]), shared), date1904)
}

export async function openStudy(file: File) {
  requireValue(
    file.size > 0 && file.size <= 96 * MIB,
    'Choose the original ASCE ZIP or workbook (up to 96 MB).',
  )
  let data: Uint8Array = new Uint8Array(await file.arrayBuffer())
  let digest = await hash(data)
  if (digest === study.zipSha256) {
    const books = Object.values(
      extract(
        data,
        (n) => n.replaceAll('\\', '/').split('/').at(-1) === study.workbook && !n.startsWith('__MACOSX'),
      ),
    )
    requireValue(books.length === 1, 'The study archive does not have one matching workbook.')
    data = books[0]
    digest = await hash(data)
  }
  requireValue(
    digest === study.workbookSha256,
    'This file does not match the reviewed ASCE supplement. Use the unmodified ZIP or workbook.',
  )
  return decodeWorkbook(data)
}
