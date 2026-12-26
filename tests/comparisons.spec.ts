import { test, expect, open, button, noOverflow } from './browser'
import AxeBuilder from '@axe-core/playwright'
import { dayNumber } from '../src/domain'
import type { Page } from '@playwright/test'

const latest = 'https://media.api.sf.gov/documents/07.27.2026_Monitoring_Report_143.pdf'
const previous = 'https://media.api.sf.gov/documents/4.29.2026_Monitoring_Report_142.pdf'
const studyButton = (page: Page) => button(page, 'Compare study')
const close = (page: Page) => button(page, 'Close dialog')
const angle = (page: Page) => page.getByRole('button', { name: /equivalent.+Actual lean unverified/i })
const badge = (page: Page) => page.getByTestId('report-banner')
const cal = (page: Page) => page.getByLabel('Observation date')
const onDay = (page: Page, date: string) =>
  page.getByRole('dialog').getByRole('button', { name: date, exact: true })
const satLink = '/?series=roof.planar.history&date=2017-03-01&study=satellite'

test('report summary links the correct PDFs, observations and distinct settlement baseline', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-26T12:00:00Z'))
  await open(page)
  const banner = badge(page)
  await expect(banner).toContainText('Reports 142 → 143')
  for (const s of ['0.3 in west', '0.3 in north', '0.05 in down']) await expect(banner).toContainText(s)
  await banner.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('These surveys are over 120 days old')
  await expect(dialog).toContainText('17.4 in on Figure 02')
  await expect(dialog).toContainText('This does not establish zero movement')
  const rows = dialog.locator('.report-row')
  await expect(rows).toHaveCount(3)
  for (const [n, probes] of [
    ['−26.0 → −26.3 in', '+11.1 → +11.0 in', '0.1 in south', 'Within chart allowance', '±0.20 in'],
    ['−24.5 → −24.5 in', '+10.9 → +11.2 in', 'Same rounded value', 'Within chart allowance', '±0.20 in'],
    ['+1.41 → +1.46 in', '0.05 in down', 'From May 10, 2021', '±0.02 in'],
  ].entries()) {
    const row = rows.nth(n)
    for (const part of probes) await expect(row).toContainText(part)
    const pdfPage = n === 2 ? 8 : 10
    await expect(row.getByRole('link').first()).toHaveAttribute('href', previous + '#page=' + pdfPage)
    await expect(row.getByRole('link').last()).toHaveAttribute('href', latest + '#page=' + pdfPage)
  }
  await expect(dialog.locator('.rounding-note a').first()).toHaveAttribute('href', previous + '#page=7')
  await noOverflow(page)
  await onDay(page, 'Apr 20, 2026').first().click()
  await expect(cal(page)).toHaveValue('2026-04-20')
  await expect(page.getByTestId('metric-x')).toHaveText('West26.0in')
  await banner.click()
  await onDay(page, 'Jul 20, 2026').first().click()
  await expect(cal(page)).toHaveValue('2026-07-20')
  await expect(page.getByLabel('Method', { exact: true })).toHaveValue('planar')
  await expect(page.getByTestId('metric-y')).toHaveText('North11.2in')
  await banner.click()
  await onDay(page, 'Jul 20, 2026').last().click()
  await expect(page.getByTestId('metric-z')).toHaveText('Down1.46in')
  await expect(page.getByLabel('Reference', { exact: true })).toHaveValue('retrofit')
  await button(page, 'cm, Centimeters').click()
  await expect(banner).toContainText('0.13 cm down')
  await button(page, 'Latest readings').click()
  await dialog.getByRole('button', { name: 'What changed since the last report?', exact: true }).click()
  await expect(dialog).toContainText('0.8 cm west')
  await expect(dialog).toContainText('0.13 cm down')
})
test('no numeric comparison is displayed when the preceding source hash has changed', async ({
  page,
}) => {
  await page.route('**/data/sources.json', async (route) => {
    const response = await route.fetch()
    const json = await response.json()
    json.reports[1].sha256 = '1'.repeat(64)
    return route.fulfill({ response, json })
  })
  await open(page)
  await expect(badge(page)).toContainText('Comparison unavailable')
  await expect(badge(page)).not.toContainText('0.3 in west')
  await badge(page).click()
  await expect(page.getByRole('dialog')).toContainText('No movement is inferred')
  await button(page, 'Review sources').click()
  await expect(page.getByLabel('Search reports')).toBeVisible()
  await close(page).click()
  await expect(page.getByTestId('metric-x')).toHaveText('West26.3in')
})
test('angle uses unchanged real components and true-to-display guide lengths', async ({ page }) => {
  await open(page)
  await expect(angle(page)).toContainText('≈ 0.224° equivalent')
  await angle(page).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Actual lean is unverified')
  await expect(dialog).toContainText('185.0 m above the mat')
  await expect(dialog).toContainText('180.4 m')
  await expect(dialog).toContainText('28.5 in horizontal')
  await expect(dialog.locator('a').first()).toHaveAttribute(
    'href',
    'https://doi.org/10.1061/JGGEFK.GTENG-10244',
  )
  const guide = async (i: number) =>
    Number((await page.getByTestId('angle-line-' + i).getAttribute('d'))!.split('L')[1].split(' ')[0]) -
    80
  const trueDx = await guide(0)
  expect(trueDx).toBeCloseTo((116 * Math.hypot(26.3, 11) * 0.0254) / 185, 8)
  expect((await guide(1)) / trueDx).toBeCloseTo(50, 8)
  await page.keyboard.press('Escape')
  await button(page, '1×').first().click()
  await button(page, 'cm, Centimeters').click()
  await expect(angle(page)).toContainText('0.224°')
  await angle(page).click()
  expect(await guide(1)).toBeCloseTo(trueDx, 8)
  await expect(dialog).toContainText('No magnification')
  await expect(dialog).toContainText('72.4 cm horizontal')
  await close(page).click()
  for (const day of ['2017-01-15', '2025-01-24', '2025-04-22', '2026-07-10']) {
    await cal(page).fill(day)
    await expect(angle(page)).toHaveCount(0)
  }
  await page.getByLabel('Interpolate').check()
  await expect(page.locator('.source-line')).toContainText('Interpolated illustration')
  await expect(angle(page)).toHaveCount(0)
  await button(page, 'Latest').click()
  await expect(angle(page)).toBeVisible()
  await page.getByLabel('Reference', { exact: true }).selectOption('retrofit')
  await expect(angle(page)).toHaveCount(0)
  await button(page, 'Settlement').click()
  await expect(angle(page)).toHaveCount(0)
})
test('study checks, native units, dates and mismatch review never overwrite a Slate row', async ({
  page,
}) => {
  await open(page)
  await studyButton(page).click()
  const modal = page.getByRole('dialog')
  await expect(modal).toContainText('processed InSAR')
  await expect(modal).toContainText('254 satellite pairs')
  await expect(modal.locator('.study-measure')).toContainText('12.4 in west · 6.1 in north')
  await expect(modal.getByRole('link', { name: 'ASCE ZIP' })).toHaveAttribute(
    'href',
    /ascelibrary\.org.+stewart\.zip$/,
  )
  const context = modal.getByRole('button', { name: /Slate · planar context/ })
  await expect(page.getByTestId('context-dots')).toHaveCount(1)
  await context.click()
  await expect(page.getByTestId('context-dots')).toHaveCount(0)
  await context.click()
  await modal.locator('.study-rows summary').click()
  await expect(modal.getByRole('table')).toContainText('−315.179')
  await expect(modal.getByRole('table')).toContainText('+154.883')
  await button(page, 'Exterior survey').click()
  await expect(modal).toContainText('340 of 340')
  await expect(modal).toContainText('0.139°')
  await expect(onDay(page, 'Jul 9, 2020')).toBeVisible()
  await expect(modal.getByRole('table')).toContainText('−414.417')
  await expect(modal.getByRole('table')).toContainText('+170.408')
  await button(page, 'Planar roof').click()
  for (const text of ['251 of 328', '77 differ', '0.863 in', '0.11 in', 'Neither source explains'])
    await expect(modal).toContainText(text)
  await expect(onDay(page, 'Jul 9, 2020')).toBeVisible()
  await expect(modal.getByRole('table')).toContainText('−409.643')
  await expect(modal.getByRole('table')).toContainText('+178.669')
  await modal.locator('.study-tabs button').last().click()
  await expect(modal).toContainText('165 of 165')
  await expect(modal).toContainText('Jul 9, 2020')
  await expect(modal).toContainText('15.8 in down')
  await expect(page.getByTestId('context-match')).toHaveCount(1)
  await button(page, 'Earlier study sample').click()
  await expect(modal.locator('.study-measure')).toContainText('May 11, 2009')
  await expect(modal.locator('.study-measure')).toContainText('7.6 in down')
  await expect(modal).toContainText('Slate on this date ≈ 7.7 in down')
  await button(page, 'View on tower').click()
  await expect(page.getByTestId('metric-z')).toHaveText('Down7.7in')
  await expect(page.locator('.study-bar')).toContainText('7.6 in down')
  await expect(page.getByTestId('study-vector')).toHaveCount(1)
  await expect(page.getByTestId('offset-vector')).toHaveCount(1)
  await button(page, 'Roof deflection').click()
  await expect(page.locator('.study-bar')).toHaveCount(0)
})
test('July 9 roof checkpoints match the chart, tower and dated share link for each method', async ({
  page,
}) => {
  for (const [id, label, west, north] of [
    ['prism', 'Exterior survey', '16.3', '6.7'],
    ['planar', 'Planar roof', '16.1', '7.0'],
  ]) {
    await open(page)
    await studyButton(page).click()
    await button(page, label).click()
    const reading = west + ' in west · ' + north + ' in north'
    await expect(page.locator('.study-plot')).toHaveAttribute('aria-label', /Jul 9, 2020/)
    await expect(page.getByTestId('context-match')).toBeVisible()
    await expect(page.locator('.study-caption')).toContainText('Slate on this date ≈ ' + reading)
    await button(page, 'View on tower').click()
    await expect(cal(page)).toHaveValue('2020-07-09')
    await expect(page.locator('.study-bar')).toContainText(reading)
    await expect(page.getByTestId('study-points').locator('path')).toHaveCount(2)
    const transform = await page.getByTestId('study-points').locator('g').getAttribute('transform')
    const cursor = await page.getByTestId('date-cursor').getAttribute('x1')
    expect(Number(transform!.match(/translate\(([^,]+)/)?.[1])).toBeCloseTo(Number(cursor), 6)
    const plot = (await page.getByTestId('plot').boundingBox())!
    await page.mouse.move(plot.x + Number(cursor), plot.y + 32)
    await expect(page.locator('.study-tip')).toContainText('Stewart · ' + reading)
    await button(page, 'Share this view').click()
    const link = await page.getByLabel('Link to selected date').inputValue()
    expect(new URL(link).search).toBe('?series=roof.' + id + '.history&date=2020-07-09&study=' + id)
    await open(page, link)
    await expect(cal(page)).toHaveValue('2020-07-09')
    await expect(page.locator('.study-bar')).toContainText(label)
    await expect(page.locator('.study-bar')).toContainText(reading)
    await expect(page.getByTestId('study-vector')).toHaveCount(1)
    await expect(page.getByTestId('offset-vector')).toHaveCount(1)
    await page.getByRole('slider', { name: 'Survey timeline' }).press('ArrowLeft')
    await expect(page.getByTestId('study-vector')).toHaveCount(0)
  }
})
test('satellite layer draws a signed project pair only on its dated stop, including keyboard and sharing', async ({
  page,
}) => {
  await open(page)
  await page.getByLabel('Method', { exact: true }).selectOption('study')
  await button(page, 'View on tower').click()
  const bar = page.locator('.study-bar')
  const marker = page.getByTestId('study-vector')
  await expect(bar).toContainText('12.4 in west · 6.1 in north')
  await expect(cal(page)).toHaveValue('2017-03-01')
  await expect(page.getByLabel('Interpolate')).toBeDisabled()
  await expect(page.getByTestId('offset-vector')).toHaveCount(0)
  await expect(page.locator('.annotation')).toContainText('No Slate reading')
  await expect(page.getByTestId('study-points').locator('path')).toHaveCount(2)
  const transform = await page.getByTestId('study-points').locator('g').getAttribute('transform')
  const cursor = Number(await page.getByTestId('date-cursor').getAttribute('x1'))
  expect(Number(transform!.match(/translate\(([^,]+)/)?.[1])).toBeCloseTo(cursor, 6)
  const plot = (await page.getByTestId('plot').boundingBox())!
  const fraction =
    (dayNumber('2017-03-01') - dayNumber('2009-05-11')) /
    (dayNumber('2026-07-20') - dayNumber('2009-05-11'))
  expect(cursor).toBeCloseTo(plot.width * fraction, 2)
  await page.mouse.move(plot.x + cursor, plot.y + 32)
  await expect(page.locator('.study-tip')).toContainText('12.4 in west')
  await button(page, 'Plan').click()
  const vector = () =>
    marker.evaluate((el) => {
      const n = (k: string) => Number(el.getAttribute(k))
      return [n('x2') - n('x1'), n('y2') - n('y1')]
    })
  const [x, y] = await vector()
  expect(x).toBeLessThan(0)
  expect(y).toBeLessThan(0)
  expect(x / y).toBeCloseTo(315.179 / 154.883, 6)
  await button(page, '1×').first().click()
  expect(x / (await vector())[0]).toBeCloseTo(50, 6)
  await button(page, 'Show reference only').click()
  await expect(marker).toHaveCount(0)
  await button(page, 'Show reference only').click()
  const timeline = page.getByRole('slider', { name: 'Survey timeline' })
  await timeline.press('ArrowLeft')
  await expect(marker).toHaveCount(0)
  await expect(bar).toContainText('No study value on this date')
  await timeline.press('ArrowRight')
  await expect(marker).toHaveCount(1)
  await expect(timeline).toHaveAttribute('aria-valuetext', /Stewart/)
  await button(page, 'Share this view').click()
  await expect(page.getByLabel('Link to selected date')).toHaveValue(/study=satellite/)
  await expect(page.getByRole('dialog')).toContainText('Private workbook rows stay in this tab')
  await page.reload()
  await expect(marker).toHaveCount(1)
  await expect(cal(page)).toHaveValue('2017-03-01')
  await button(page, 'Remove study layer').click()
  await expect(marker).toHaveCount(0)
  await expect(page.getByTestId('study-points')).toHaveCount(0)
  await expect(page.getByLabel('Interpolate')).toBeEnabled()
  expect(page.url()).not.toContain('study=')
})
test('a rejected file does not affect the public layer, write to storage or trigger network submission', async ({
  page,
}) => {
  const sent: string[] = []
  page.on('request', (r) => {
    if (r.method() !== 'GET') sent.push(r.url())
  })
  await open(page, satLink)
  await studyButton(page).click()
  await page.getByLabel('Original ASCE file').setInputFiles({
    name: 'GTENG-10244 Data.xlsx',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from('not a workbook'),
  })
  await expect(page.getByRole('alert')).toContainText('does not match the reviewed ASCE supplement')
  await expect(page.getByRole('dialog')).toContainText('One study checkpoint.')
  await close(page).click()
  await expect(page.getByTestId('study-vector')).toHaveCount(1)
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0])
  expect(sent).toEqual([])
})
test('missing lazy study module leaves the archive and summaries usable', async ({ page }) => {
  await page.route('**/assets/Study-*.js', (route) => route.abort())
  await open(page)
  await studyButton(page).click()
  await expect(page.getByRole('alert')).toContainText('The study could not load')
  await button(page, 'Changes').click()
  await expect(page.getByRole('dialog')).toContainText('0.3 in west')
  await close(page).click()
  await expect(page.getByTestId('metric-x')).toHaveText('West26.3in')
})
test('fallback draws a separate study vector without creating a measured roof point', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      ...args: unknown[]
    ) {
      return type === 'webgl2' ? null : Reflect.apply(original, this, [type, ...args])
    } as typeof original
  })
  await open(page, satLink)
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-renderer', 'fallback')
  await expect(page.getByTestId('study-vector')).toHaveCount(1)
  await expect(page.getByTestId('offset-vector')).toHaveCount(0)
})
test('comparison, angle and study inspectors meet automated WCAG checks', async ({ page }) => {
  await open(page)
  for (const trigger of [badge(page), angle(page), studyButton(page)]) {
    await trigger.click()
    const dialog = page.getByRole('dialog')
    if ((await dialog.locator('h2').innerText()) === 'Compare the original study')
      await dialog.locator('.study-rows summary').click()
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    expect(violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary])).toEqual([])
    await close(page).click()
  }
})

test('a pending listing is visible without advancing accepted endpoints or the latest dashboard', async ({
  page,
}) => {
  // Simulate a catalog-only update, with no new measurements or PDF metadata.
  for (const asset of ['sources', 'observations']) {
    await page.route('**/data/' + asset + '.json', async (route) => {
      const response = await route.fetch()
      const json = await response.json()
      if (asset === 'sources') {
        json.reports.unshift({
          number: 144,
          cityId: 9999999,
          url: 'https://media.api.sf.gov/documents/test-fixture.pdf',
          supplements: [],
        })
      } else {
        json.latestListed = 144
      }
      await route.fulfill({ response, json })
    })
  }
  await open(page, '/?date=2025-01-24')
  await expect(badge(page)).toContainText('Review pending')
  await expect(badge(page)).toContainText('Reports 142 → 143')
  await expect(badge(page)).toContainText('0.05 in down')
  await badge(page).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('A newer listing awaits review')
  await dialog.locator('nav').getByRole('button', { name: 'Latest' }).click()
  await expect(dialog).toContainText('Jul 21, 2026')
  await expect(dialog).toContainText('Jul 20, 2026')
  await close(page).click()
  await expect(cal(page)).toHaveValue('2025-01-24')
  await expect(page.locator('.angle-control')).toHaveCount(0)
})
