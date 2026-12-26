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
