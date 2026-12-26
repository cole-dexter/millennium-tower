import { button, expect, open, test, vector } from './browser'
import AxeBuilder from '@axe-core/playwright'

test('camera pinch and touch drag respond without changing the reading', async ({ page }) => {
  await open(page)
  const session = await page.context().newCDPSession(page)
  const pos = await page.getByTestId('viewport').boundingBox()
  const x = Math.round(pos!.x + pos!.width * 0.5),
    y = Math.round(pos!.y + pos!.height * 0.5)
  const point = (id: number, x: number, y: number) => ({ id, x, y, radiusX: 1, radiusY: 1 })
  const before = await vector(page)
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point(1, x, y)] })
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [point(1, x + 69, y)],
  })
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect.poll(async () => (await vector(page)).dx).not.toBe(before.dx)
  await button(page, 'Reset view').tap()
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [point(1, x - 28, y), point(2, x + 28, y)],
  })
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [point(1, x - 55, y), point(2, x + 55, y)],
  })
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect.poll(async () => (await vector(page)).dx).toBeGreaterThan(before.dx * 1.3)
  await expect(page.getByTestId('metric-x')).toHaveText('West26.3in')
})

test('mobile reading and navigation pass automated accessibility checks', async ({ page }) => {
  await open(page)
  const violations = (
    await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  ).violations
  expect(
    violations.map((v) => ({
      id: v.id,
      description: v.help,
      example: v.nodes[0].target,
      reason: v.nodes[0].failureSummary,
    })),
  ).toEqual([])
})

test('phone inspectors and the active study layer pass automated accessibility checks', async ({
  page,
}) => {
  await open(page)
  const audit = async () => {
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    expect(violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary])).toEqual([])
  }
  await page.getByTestId('report-banner').tap()
  await audit()
  await button(page, 'Close dialog').tap()
  await page.locator('.angle-control').tap()
  await audit()
  await button(page, 'Study').tap()
  await page.locator('.study-rows summary').tap()
  await expect(page.getByRole('dialog').getByRole('table')).toBeVisible()
  await audit()
  await button(page, 'View on tower').tap()
  await expect(page.getByTestId('study-vector')).toHaveCount(1)
  await audit()
})
