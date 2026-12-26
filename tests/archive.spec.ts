import { readFileSync } from 'node:fs'
import { button, expect, noOverflow, open, test, vector } from './browser'
import AxeBuilder from '@axe-core/playwright'

test('filter, paginate, sort, inspect flags and jump from a real row', async ({ page }) => {
  await open(page)
  await button(page, 'Data table').click()
  const modal = page.getByRole('dialog')
  await expect(modal.getByRole('table')).toBeVisible()
  await expect(modal.locator('tbody tr')).toHaveCount(40)
  await expect(modal.locator('tbody tr').first()).toContainText('2026-07-21')
  await button(page, 'Next').click()
  await expect(modal).toContainText('Page 2 of 30')
  await button(page, 'Previous').click()
  await page.getByLabel('Filter by year').selectOption('2017')
  await modal.getByRole('button', { name: /Date ↓/ }).click()
  const first = modal.locator('tbody tr').first()
  await expect(first).toContainText('2017-01-15')
  await expect(first).toContainText('—')
  await first.getByText('Flagged').click()
  await expect(first).toContainText('No north–south vertex')
  await page.getByLabel('Table series').selectOption('settlement.SM-27.history')
  await expect(page.getByLabel('Filter by year')).toHaveValue('')
  await button(page, '2006-09-20').click()
  await expect(modal).toHaveCount(0)
  await expect(page.getByTestId('metric-z')).toContainText('0.0in')
  await expect(page.locator('.caution')).toContainText('predates')
  await expect(page.getByTestId('offset-vector')).toHaveCount(0)
  await button(page, 'Plan').click()
  await expect(page.getByText('No plotted markers')).toBeVisible()
  await expect(page.locator('.map-spot')).toHaveCount(0)
})

test('source lookup shows checksums only where retrieved and exports exact local files', async ({
  page,
}) => {
  await open(page)
  await button(page, 'Sources').click()
  const reports = page.locator('.report')
  await expect(reports).toHaveCount(143)
  await page.getByLabel('Only retrieved PDFs').check()
  await expect(reports).toHaveCount(13)
  await page.getByLabel('Search reports').fill('143')
  await expect(reports).toHaveCount(1)
  await reports.locator('summary').click()
  await expect(reports.locator('code')).toContainText('02e96b31e6ddde26')
  await expect(reports).toContainText('Jul 23, 2026')
  await page.getByLabel('Search reports').fill('not a report')
  await expect(page.getByText('No matching report.')).toBeVisible()
  const links = page.locator('.downloads a')
  for (const [i, file] of ['observations.csv', 'observations.json', 'sources.json'].entries()) {
    const pending = page.waitForEvent('download')
    await links.nth(i).click()
    const download = await pending
    expect(download.suggestedFilename()).toBe(file)
    const expected = readFileSync('public/data/' + file)
    expect(readFileSync(await download.path()).equals(expected)).toBe(true)
  }
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('latest, milestone and methodology dialogs separate source dates and measurement limits', async ({
  page,
}) => {
  await open(page)
  await button(page, 'Latest readings').click()
  const modal = page.getByRole('dialog')
  await expect(modal.locator('.summary-row')).toHaveCount(6)
  await expect(modal).toContainText('Jul 27, 2026')
  await expect(modal).toContainText('Jul 23, 2026')
  await expect(modal).toContainText('Jul 21, 2026')
  await expect(modal).toContainText('Jul 20, 2026')
  await modal.locator('.summary-row').nth(2).click()
  await expect(page.getByTestId('metric-z')).toContainText('17.4in')
  await button(page, 'Milestones').click()
  await expect(modal.locator('.event-list li')).toHaveCount(5)
  await expect(modal).toContainText('Aug 3, 2023')
  await modal.locator('.event-list button').last().click()
  await expect(page.getByLabel('Observation date')).toHaveValue(/^2023-0[78]/)
  await button(page, 'Methodology').click()
  await expect(modal).toContainText('Project', { ignoreCase: true })
  await expect(modal).toContainText('reporting triggers')
  await expect(modal).toContainText('no tilt angle')
  await button(page, 'Close dialog').click()
})

test('WebGL absence gives a useful keyboard-operable diagram and no renderer request', async ({
  page,
}) => {
  const requested: string[] = []
  page.on('request', (r) => requested.push(r.url()))
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value: function (type: string, ...args: unknown[]) {
        return type === 'webgl2' ? null : Reflect.apply(get, this, [type, ...args])
      },
    })
  })
  await open(page)
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-renderer', 'fallback')
  await expect(page.getByText(/WebGL unavailable/)).toBeVisible()
  await expect(page.getByTestId('offset-vector')).toHaveCount(1)
  expect(requested.some((url) => url.includes('/renderer-'))).toBe(false)
  const prior = await vector(page)
  await page.locator('.interactive-scene').press('ArrowRight')
  expect((await vector(page)).dx).not.toBe(prior.dx)
  await button(page, 'Settlement').click()
  await expect(page.getByTestId('projection')).toContainText('18 new piles')
  await button(page, 'Plan').click()
  await expect(page.locator('.map-spot')).toHaveCount(29)
})

test('an unavailable index leaves the dated archive and direct report accessible', async ({ page }) => {
  await page.route('**/data/sources.json', (route) =>
    route.fulfill({ status: 503, body: 'unavailable' }),
  )
  await open(page)
  await button(page, 'Sources').click()
  await expect(page.getByRole('dialog').getByRole('status')).toContainText('Source index unavailable')
  await expect(page.getByRole('dialog').getByRole('link')).toHaveAttribute(
    'href',
    /^https:\/\/media\.api\.sf\.gov\/documents\/07.27.2026/,
  )
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('metric-x')).toHaveText('West26.3in')
})

test('loading, offline, empty and malformed data leave no invented value and allow retry', async ({
  page,
}) => {
  let release: () => void = () => {}
  const hold = new Promise<void>((resolve) => {
    release = resolve
  })
  let step = 0
  await page.route('**/data/observations.json', async (route) => {
    step++
    switch (step) {
      case 1:
        await hold
        return route.abort('failed')
      case 2:
        return route.fulfill({ json: { version: 1, unit: 'in', series: [] } })
      case 3:
        return route.fulfill({ json: { version: 1, unit: 'in', series: [{}] } })
      default:
        return route.fallback()
    }
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await expect(page.getByText('Loading survey history…')).toBeVisible()
  release()
  for (const expected of ['could not be loaded', 'contains no readings', 'could not be loaded']) {
    await expect(page.getByRole('alert')).toContainText(expected)
    await expect(page.getByTestId('metric-x')).toHaveCount(0)
    await button(page, 'Try again').click()
  }
  await expect(page.getByTestId('metric-x')).toHaveText('West26.3in')
})

test('production explorer, archive and marker plan have no automated WCAG A/AA violations', async ({
  page,
}) => {
  await open(page)
  const states = [
    async () => {},
    async () => button(page, 'Data table').click(),
    async () => page.getByRole('dialog').getByRole('button', { name: 'Sources' }).click(),
    async () => {
      await page.keyboard.press('Escape')
      await button(page, 'Settlement').click()
      await button(page, 'Plan').click()
    },
  ]
  for (const setUp of states) {
    await setUp()
    await noOverflow(page)
    const violations = (
      await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
    ).violations
    expect
      .soft(
        violations.map((v) => ({
          id: v.id,
          description: v.help,
          targets: v.nodes.map((n) => n.target),
          reason: v.nodes[0].failureSummary,
        })),
      )
      .toEqual([])
  }
})
