// Capture the existing release bundle on loopback. No third-party requests.
import { mkdir, writeFile } from 'node:fs/promises'
import { platform, arch } from 'node:os'
import process from 'node:process'
import { chromium, webkit } from '@playwright/test'
import { preview } from 'vite'

const url = 'http://127.0.0.1:4175'
const desktop = { width: 1440, height: 920 }
const screenshots = process.argv.includes('--screenshots')
const server = await preview({
  preview: { host: '127.0.0.1', port: 4175, strictPort: true, open: false },
})
let browser, safari
const errors = []

async function observe(
  browser,
  { viewport = desktop, isMobile = false, route = '', fallback = false } = {},
) {
  // A new context for every navigation gives each sample a fresh HTTP cache.
  const page = await browser.newPage({
    viewport,
    isMobile,
    hasTouch: isMobile,
    deviceScaleFactor: 1,
    locale: 'en-US',
    timezoneId: 'America/Los_Angeles',
    reducedMotion: 'reduce',
  })
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('request', (request) => {
    if (new URL(request.url()).origin !== url) errors.push('Unexpected origin')
  })
  await page.addInitScript((forceFallback) => {
    if (forceFallback) {
      const original = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return type === 'webgl2' ? null : Reflect.apply(original, this, [type, ...args])
      }
    }
    const timings = (window.timings = {})
    const observer = new MutationObserver(() => {
      if (!timings.readingMs && document.querySelector('.metric-number')) {
        timings.readingMs = Math.round(performance.now())
      }
      if (document.querySelector('[data-renderer="webgl"],[data-renderer="fallback"]')) {
        observer.disconnect()
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            timings.modelMs = Math.round(performance.now())
          }),
        )
      }
    })
    observer.observe(document, { attributes: true, childList: true, subtree: true })
  }, fallback)
  await page.goto(url + '/' + route)
  await page.waitForFunction(
    () => window.timings?.modelMs && document.querySelector('[data-testid="date-cursor"]'),
  )
  await page.evaluate(() => document.fonts.ready)
  if (
    (await page.locator('[data-renderer]').getAttribute('data-renderer')) !==
    (fallback ? 'fallback' : 'webgl')
  )
    throw new Error('Unexpected render path')
  return page
}

async function snapshot(browser, name, options = {}, show) {
  const page = await observe(browser, options)
  try {
    if (show) await show(page)
    await page.screenshot({
      path: 'docs/screenshots/' + name + '.jpg',
      quality: 95,
      type: 'jpeg',
      fullPage: true,
      animations: 'disabled',
    })
  } finally {
    await page.close()
  }
}

try {
  await mkdir('.review', { recursive: true })
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] })
  const samples = []
  for (let i = 0; i < 5; i++) {
    const page = await observe(browser)
    const sample = await page.evaluate(async () => {
      await new Promise((resolve) => requestAnimationFrame(resolve))
      const resources = performance
        .getEntries()
        .filter((r) => ['navigation', 'resource'].includes(r.entryType))
      const bytes = (key) => resources.reduce((sum, r) => sum + r[key], 0)
      return {
        ...window.timings,
        firstContentfulPaintMs: Math.round(
          performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0,
        ),
        requestCount: resources.length,
        transferBytes: bytes('transferSize'),
        decodedBytes: bytes('decodedBodySize'),
      }
    })
    samples.push(sample)
    await page.close()
  }
  const median = Object.fromEntries(
    Object.keys(samples[0]).map((key) => [key, samples.map((s) => s[key]).sort((a, b) => a - b)[2]]),
  )
  const result = {
    captured: new Date().toISOString().slice(0, 10),
    node: process.version,
    platform: platform() + ' ' + arch(),
    chromium: browser.version(),
    viewport: desktop,
    dpr: 1,
    graphics: 'SwiftShader',
    cache: 'new browser context for each sample, one Chromium process',
    server: 'Vite production preview on loopback',
    median,
    samples,
  }
  console.log(result)
  if (screenshots) {
    await mkdir('docs/screenshots', { recursive: true })
    await snapshot(browser, 'explorer')
    await snapshot(browser, 'cutaway', {
      viewport: { width: 1280, height: 800 },
      route: '?series=settlement.planar.history',
    })
    await snapshot(browser, 'markers', {
      viewport: { width: 1280, height: 800 },
      route: '?series=settlement.LE-01.retrofit&view=plan',
    })
    await snapshot(browser, 'archive', { viewport: { width: 1280, height: 940 } }, (page) =>
      page.getByRole('button', { name: 'Data table' }).click(),
    )
    await snapshot(browser, 'fallback', {
      viewport: { width: 1280, height: 800 },
      fallback: true,
      route: '?date=2023-01-23',
    })
    safari = await webkit.launch()
    await snapshot(safari, 'phone', { viewport: { width: 390, height: 844 }, isMobile: true })
    await snapshot(safari, 'tablet', { viewport: { width: 820, height: 1180 }, isMobile: true })
  }
  if (errors.length) throw new Error(errors.join(', '))
  await writeFile('.review/performance.json', JSON.stringify(result, null, 2) + '\n')
} finally {
  await browser?.close()
  await safari?.close()
  await server.close()
}
