import { test as base, expect } from '@playwright/test'
import type { Page } from '@playwright/test'

// Exercise the release bundle with no external assets, APIs or analytics.
export const test = base.extend<{ isolated: void }>({
  isolated: [
    async ({ page, baseURL }, use) => {
      const failures: string[] = []
      page.on('pageerror', (error) => failures.push(error.message))
      page.on('console', (msg) => {
        if (msg.type() === 'error' && /THREE|[Ss]ecurity [Pp]olicy|[Ss]hader/.test(msg.text()))
          failures.push(msg.text())
      })
      await page.route('**/*', async (route) => {
        const url = new URL(route.request().url())
        if (url.origin !== baseURL) {
          failures.push('Unexpected external request to ' + url.origin)
          await route.abort()
        } else await route.continue()
      })
      await use()
      expect(failures).toEqual([])
    },
    { auto: true },
  ],
})
export { expect }
export const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
export async function open(page: Page, url = '/') {
  await page.goto(url)
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-renderer', /webgl|fallback/)
  await page.evaluate(() => document.fonts.ready)
}
export async function vector(page: Page) {
  return page.getByTestId('offset-vector').evaluate((line) => {
    const v = (key: string) => Number(line.getAttribute(key))
    return { x: v('x1'), y: v('y1'), dx: v('x2') - v('x1'), dy: v('y2') - v('y1') }
  })
}
export async function noOverflow(page: Page) {
  const dimensions = await page.evaluate(() => ({
    page: document.documentElement.scrollWidth - window.innerWidth,
    dialog: document.querySelector('dialog')
      ? document.querySelector('dialog')!.scrollWidth - document.querySelector('dialog')!.clientWidth
      : 0,
    body: document.body.scrollWidth - window.innerWidth,
  }))
  for (const [key, amount] of Object.entries(dimensions)) expect(amount, key).toBeLessThanOrEqual(1)
}
