import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { build } from 'vite'
import { test, expect, open, button, noOverflow } from './browser'
import { sampleFiles } from './workbook'

// A separate, ephemeral application build trusts ONLY the synthetic books below.
// Production continues to pin the publisher's digests and rejects these same files.
// No browser cryptography or parser behavior is stubbed.
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex')
const { book, zip } = sampleFiles()
const policy = resolve('data/study.json')
const publicInfo = JSON.parse(readFileSync(policy, 'utf8'))
const assets = new Map<string, Buffer>()
test.beforeAll(async () => {
  const output = await build({
    logLevel: 'error',
    publicDir: false,
    plugins: [
      {
        name: 'synthetic-workbook-for-tests-only',
        enforce: 'pre',
        load(id: string) {
          if (id === policy)
            return JSON.stringify({ ...publicInfo, zipSha256: sha(zip), workbookSha256: sha(book) })
        },
      },
    ],
    build: { write: false },
  })
  for (const bundle of Array.isArray(output) ? output : [output]) {
    if (!('output' in bundle)) throw Error('Expected in-memory build')
    for (const item of bundle.output) {
      const body = item.type === 'chunk' ? item.code : item.source
      assets.set('/' + item.fileName, Buffer.from(body as Uint8Array))
    }
  }
  expect([...assets.values()].some((b) => b.includes(sha(book)))).toBe(true)
  expect([...assets.values()].some((b) => b.includes(publicInfo.workbookSha256))).toBe(false)
})
test('isolated fixture imports both ZIP and workbook through file picker, preserves dates and clears on removal or reload', async ({
  page,
  baseURL,
}) => {
  const unexpected: string[] = []
  page.on('request', (r) => {
    if (r.method() !== 'GET' || new URL(r.url()).origin !== baseURL) unexpected.push(r.url())
  })
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    const resource = url.pathname === '/' ? '/index.html' : url.pathname
    const body = assets.get(resource)
    if (!body || url.origin !== baseURL) return route.fallback()
    if (resource === '/index.html') {
      const response = await route.fetch()
      return route.fulfill({ response, body })
    }
    const contentType = resource.endsWith('.js')
      ? 'text/javascript'
      : resource.endsWith('.css')
        ? 'text/css'
        : 'font/woff2'
    return route.fulfill({ status: 200, body, contentType })
  })
  await open(page)
  await button(page, 'Compare study').click()
  const modal = page.getByRole('dialog')
  await modal
    .getByLabel('Original ASCE file')
    .setInputFiles({ name: 'fixture.zip', mimeType: 'application/zip', buffer: zip })
  await expect(modal).toContainText('Verified workbook in this tab')
  const slider = modal.getByRole('slider', { name: 'Study sample' })
  await expect(slider).toHaveValue('253')
  await expect(slider).toHaveAttribute('aria-valuetext', 'Mar 1, 2017')
  await slider.press('Home')
  await expect(slider).toHaveAttribute('aria-valuetext', 'May 10, 2009')
  await expect(button(page, 'View on tower')).toHaveCount(0)
  await slider.press('End')
  await button(page, 'Exterior survey').click()
  await expect(slider).toHaveValue('170')
  await expect(modal).toContainText('Calculated locally')
  await slider.press('Home')
  await button(page, 'Later study sample').click()
  await expect(modal.locator('.study-measure')).toContainText('E–W unavailable')
  await button(page, 'Planar roof').click()
  await expect(slider).toHaveValue('165')
  await expect(modal).toContainText('Calculated locally')
  await button(page, 'Next differing date').click()
  await expect(modal.locator('.study-caption')).toContainText('Outside the 0.11 in comparison tolerance')
  await expect(modal.locator('.study-audit')).toHaveAttribute('data-compared', /^[1-9]/)
  await modal.locator('.study-tabs button').last().click()
  await expect(slider).toHaveValue('186')
  await modal.locator('.study-markers select').selectOption('marker.B')
  await slider.press('Home')
  await expect(slider).toHaveAttribute('aria-valuetext', 'Sep 20, 2006')
  await expect(modal.locator('.study-markers')).toContainText('LE-04')
  await modal.locator('.study-rows summary').click()
  await expect(modal.locator('tbody tr')).toHaveCount(187)
  await noOverflow(page)
  await modal.locator('.study-markers select').selectOption('settlement')
  await slider.press('Home')
  await expect(modal.locator('.study-measure')).toContainText('Vertical unavailable')
  await modal.locator('tbody tr').nth(22).getByRole('button').click()
  await expect(slider).toHaveAttribute('aria-valuetext', 'May 11, 2009')
  await expect(modal.locator('.study-measure')).toContainText('7.6 in down')
  await button(page, 'View on tower').click()
  await expect(page.locator('.study-bar')).toContainText('Local workbook')
  await expect(page.getByTestId('study-points').locator('path')).toHaveCount(165)
  await expect(page.getByTestId('metric-z')).toHaveText('Down7.7in')
  await page.locator('.study-bar button').first().click()
  await button(page, 'Remove file').click()
  await expect(modal.getByText('Verified workbook in this tab')).toHaveCount(0)
  await expect(page.getByTestId('study-points').locator('path')).toHaveCount(2)
  await modal
    .getByLabel('Original ASCE file')
    .setInputFiles({ name: 'fixture.xlsx', mimeType: 'application/octet-stream', buffer: book })
  await expect(modal).toContainText('Verified workbook in this tab')
  await button(page, 'Satellite').click()
  await button(page, 'View on tower').click()
  await expect(page.getByTestId('study-vector')).toHaveCount(1)
  await expect(page.locator('.study-bar')).toContainText('Local workbook')
  expect(page.url()).not.toContain('fixture')
  await page.reload()
  await expect(page.locator('.study-bar')).toContainText('Checkpoints only')
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0])
  expect(unexpected).toEqual([])
})
