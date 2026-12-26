// Optional, local-only audit of the publisher file through the production browser UI.
// Keep the workbook outside source control. Never emit it or any individual rows.
import { createHash } from 'node:crypto'
import { readFile, stat } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'
import { preview } from 'vite'

const meta = JSON.parse(await readFile('data/study.json', 'utf8'))
async function audit(path) {
  if (!path) throw Error('Supply an original ASCE ZIP or workbook after npm run build.')
  const info = await stat(path)
  if (!info.isFile() || !info.size || info.size > 96 * 1024 * 1024)
    throw Error('Expected a regular file up to 96 MiB.')
  const digest = createHash('sha256')
    .update(await readFile(path))
    .digest('hex')
  if (![meta.zipSha256, meta.workbookSha256].includes(digest))
    throw Error('Unreviewed SHA-256. No workbook contents were processed.')
  const reference = JSON.parse(await readFile('dist/data/observations.json', 'utf8')).source
  const { review } = meta
  const same = reference.number === review.report && reference.sha256 === review.sha256
  const host = '127.0.0.1',
    port = 4176
  const origin = 'http://' + host + ':' + port
  const server = await preview({ preview: { host, port, strictPort: true, open: false } })
  let browser
  try {
    browser = await chromium.launch()
    const page = await browser.newPage({ reducedMotion: 'reduce', serviceWorkers: 'block' })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route('**/*', (r) => {
      if (new URL(r.request().url()).origin === origin && r.request().method() === 'GET')
        return r.continue()
      errors.push('Unexpected network request was blocked')
      return r.abort()
    })
    await page.goto(origin + '/')
    await page.getByRole('button', { name: 'Compare study' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Original ASCE file').setInputFiles(resolve(path))
    await dialog
      .getByText('Verified workbook in this tab', { exact: true })
      .or(dialog.getByRole('alert'))
      .first()
      .waitFor()
    if (await dialog.getByRole('alert').count())
      throw Error('Workbook verification failed. Review source, format and checkpoints.')
    const results = {}
    for (const [key, label] of Object.entries({
      satellite: 'Satellite',
      prism: 'Exterior survey',
      planar: 'Planar roof',
      settlement: 'Settlement',
    })) {
      await dialog.getByRole('button', { name: label, exact: true }).click()
      const rows = Number(await dialog.getByRole('slider').getAttribute('max')) + 1
      const result = { rows }
      if (rows !== meta.series[key].rows) errors.push(key + ' date count changed')
      if (key !== 'satellite') {
        const values = await dialog.locator('.study-audit').evaluate((el) => ({ ...el.dataset }))
        result.compared = Number(values.compared)
        result.within = Number(values.within)
        result.maxIn = Number(values.maxIn)
        const baseline = review[key]
        if (!Number.isFinite(result.compared) || !result.compared) errors.push(key + ' has no overlap')
        if (
          same &&
          (result.within !== baseline.within ||
            result.compared !== baseline.compared ||
            (baseline.maxIn !== undefined && baseline.maxIn !== result.maxIn))
        )
          errors.push(key + ' differs from the recorded overlap review')
      }
      results[key] = result
    }
    const markerColumns = (await dialog.locator('.study-markers select option').count()) - 1
    if (markerColumns <= 0) errors.push('No individual settlement columns')
    console.log(
      JSON.stringify(
        {
          fileSha256: digest,
          report: reference.number,
          pdfSha256: reference.sha256,
          matchedReferenceEdition: same,
          markerColumns,
          results,
        },
        null,
        2,
      ),
    )
    if (errors.length) throw Error(errors.join('. '))
    if (!same)
      throw Error(
        'The published PDF differs from the pinned comparison edition. Review changes manually.',
      )
  } finally {
    await browser?.close()
    await server.close()
  }
}
try {
  await audit(process.argv[2])
} catch (error) {
  console.error('Study review stopped. ' + error.message)
  process.exitCode = 1
}
