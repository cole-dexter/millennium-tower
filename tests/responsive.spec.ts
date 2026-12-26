import { button, expect, noOverflow, open, test, vector } from './browser'

test.use({ reducedMotion: 'reduce' })
test('touchscreen controls, archive navigation and reduced motion', async ({ page }) => {
  await open(page)
  await noOverflow(page)
  expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true)
  expect(
    await button(page, 'Settlement').evaluate((el) => getComputedStyle(el).transitionDuration),
  ).toBe('0s')
  await expect(page.getByLabel('Observation date')).toHaveValue('2026-07-21')
  await expect(page.locator('.compact-date')).toHaveText('Jul 21, 2026')
  await button(page, 'cm, Centimeters').tap()
  await expect(page.getByTestId('metric-x')).toHaveText('West66.8cm')
  const prior = await vector(page)
  await button(page, 'Zoom in').tap()
  await expect.poll(async () => (await vector(page)).dx).toBeGreaterThan(prior.dx)
  await button(page, 'Reset view').tap()
  await button(page, 'Settlement').tap()
  await expect(page.getByTestId('metric-z')).toHaveText('Down44.2cm')
  await button(page, 'Plan').tap()
  const marker = page.getByRole('button', { name: /^SM-27 ·/ })
  await marker.tap()
  await expect(page.getByLabel('Measure', { exact: true })).toHaveValue('SM-27')
  await button(page, 'Previous observation').tap()
  await expect(page.getByLabel('Observation date')).not.toHaveValue('2026-07-20')
  await button(page, 'Latest').tap()
  await expect(page.getByLabel('Observation date')).toHaveValue('2026-07-20')
  await button(page, 'Open readings, data and sources').tap()
  const modal = page.getByRole('dialog')
  await expect(modal.getByRole('heading', { name: 'Latest readings' })).toBeVisible()
  await noOverflow(page)
  await modal.locator('nav button').nth(1).tap()
  await expect(modal.getByRole('table')).toBeVisible()
  await noOverflow(page)
  await modal.locator('nav button').last().tap()
  await expect(modal.locator('.report')).toHaveCount(143)
  await button(page, 'Close dialog').tap()
  await expect(modal).toHaveCount(0)
})

test('layout adapts to resizing, smaller phones and landscape tablets', async ({ page }, info) => {
  await open(page, '/?series=settlement.planar.retrofit&unit=cm')
  const widths = info.project.name.includes('iPad')
    ? [
        [768, 1024],
        [1024, 768],
        [1180, 820],
      ]
    : info.project.name.includes('iPhone')
      ? [
          [320, 600],
          [375, 667],
          [430, 932],
        ]
      : [
          [360, 740],
          [540, 700],
          [900, 900],
          [920, 650],
          [1280, 720],
        ]
  for (const [width, height] of widths) {
    await page.setViewportSize({ width, height })
    await expect
      .poll(async () => Math.round((await page.getByTestId('viewport').boundingBox())!.width))
      .toBe(width)
    await noOverflow(page)
    const bounds = await page.evaluate(() => {
      const regions = [
        '.site-header',
        '.readout h1',
        '.fields',
        '.results',
        '.scene-foot',
        '.camera-tabs',
        '.transport',
        '.chart-header',
        '.timeline',
        '.site-footer',
      ]
      return regions.map((selector) => {
        const el = document.querySelector<HTMLElement>(selector)!
        const rect = el.getBoundingClientRect()
        return {
          selector,
          left: rect.left,
          right: rect.right,
          overflow: el.scrollWidth - el.clientWidth,
        }
      })
    })
    for (const b of bounds) {
      expect(b.left, b.selector + ' at ' + width).toBeGreaterThanOrEqual(-1)
      expect(b.right, b.selector + ' at ' + width).toBeLessThanOrEqual(width + 1)
      expect(b.overflow, b.selector + ' at ' + width).toBeLessThanOrEqual(2)
    }
  }
})
test('report, angle and satellite views support touch and retain distinct source context', async ({
  page,
}, info) => {
  if (info.project.name.includes('iPhone')) await page.setViewportSize({ width: 320, height: 600 })
  await open(page)
  const report = page.getByTestId('report-banner')
  await expect(report).toContainText('0.05 in down')
  await report.tap()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('May 10, 2021')
  await expect(dialog).toContainText('Jul 21, 2026')
  await noOverflow(page)
  await button(page, 'Close dialog').tap()
  await page.locator('.angle-control').tap()
  await expect(dialog).toContainText('0.224°')
  await expect(dialog).toContainText('Actual lean is unverified')
  await noOverflow(page)
  await button(page, 'Study').tap()
  await expect(dialog.locator('.study-plot')).toBeVisible()
  await dialog.locator('.study-rows summary').tap()
  await expect(dialog.getByRole('table')).toContainText('−315.179')
  await noOverflow(page)
  await dialog.getByRole('button', { name: 'Planar roof', exact: true }).tap()
  await expect(dialog).toContainText('77 differ')
  await noOverflow(page)
  await dialog.getByRole('button', { name: 'Satellite', exact: true }).tap()
  await button(page, 'View on tower').tap()
  await expect(page.getByTestId('study-vector')).toHaveCount(1)
  await expect(page.getByTestId('offset-vector')).toHaveCount(0)
  await expect(page.getByLabel('Observation date')).toHaveValue('2017-03-01')
  const strip = page.locator('.study-bar')
  await expect(strip).toBeInViewport({ ratio: 0.95 })
  await expect(strip).toContainText('12.4 in west')
  expect((await strip.boundingBox())!.y).toBeLessThan(
    (await page.getByTestId('viewport').boundingBox())!.y,
  )
  await button(page, 'cm, Centimeters').tap()
  await expect(strip).toContainText('31.5 cm west')
  await noOverflow(page)
  await button(page, 'Remove study layer').tap()
  await expect(strip).toHaveCount(0)
  await button(page, 'Latest').tap()
  await expect(page.getByLabel('Observation date')).toHaveValue('2026-07-20')
})
