// Capture the existing release bundle on loopback. No third-party requests.
import { mkdir, writeFile } from 'node:fs/promises'
import { platform, arch } from 'node:os'
import process from 'node:process'
import { chromium, webkit } from '@playwright/test'
import { preview } from 'vite'

const url = 'http://127.0.0.1:4175'
const controlURL = 'http://127.0.0.1:4177'
const baselineIndex = process.argv.indexOf('--baseline')
const baseline = baselineIndex < 0 ? undefined : process.argv[baselineIndex + 1]
if (baselineIndex >= 0 && !baseline) throw Error('Supply the previous build directory after --baseline.')
const desktop = { width: 1440, height: 920 }
const screenshots = process.argv.includes('--screenshots')
const server = await preview({
  preview: { host: '127.0.0.1', port: 4175, strictPort: true, open: false },
})
let browser, safari, control
const errors = []

async function observe(
  browser,
  { viewport = desktop, isMobile = false, route = '', fallback = false, origin = url } = {},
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
    if (new URL(request.url()).origin !== origin) errors.push('Unexpected origin')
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
  await page.goto(origin + '/' + route)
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
    await page.locator('.banner-reading, .banner-unavailable').first().waitFor()
    if (show) await show(page)
    await page.mouse.move(2, 2)
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    )
    await page.screenshot({
      path: 'docs/screenshots/' + name + '.jpg',
      quality: 95,
      type: 'jpeg',
      fullPage: !(await page.locator('dialog[open]').count()),
      animations: 'disabled',
    })
  } finally {
    await page.close()
  }
}

try {
  await mkdir('.review', { recursive: true })
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] })
  if (baseline)
    control = await preview({
      build: { outDir: baseline },
      preview: { host: '127.0.0.1', port: 4177, strictPort: true, open: false },
    })
  const samples = [],
    previous = []
  const measure = async (origin) => {
    const page = await observe(browser, { origin })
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
    await page.close()
    return sample
  }
  // Alternate the leading build to distribute browser startup and host load.
  for (let i = 0; i < (baseline ? 9 : 5); i++) {
    if (baseline && i % 2 === 0) previous.push(await measure(controlURL))
    samples.push(await measure(url))
    if (baseline && i % 2 === 1) previous.push(await measure(controlURL))
  }
  const medianOf = (items) =>
    Object.fromEntries(
      Object.keys(items[0]).map((key) => [
        key,
        items.map((s) => s[key]).sort((a, b) => a - b)[Math.floor(items.length / 2)],
      ]),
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
    median: medianOf(samples),
    samples,
    ...(baseline
      ? {
          baseline: {
            order: 'baseline first on pairs 1, 3, 5, 7, 9',
            median: medianOf(previous),
            samples: previous,
          },
        }
      : {}),
  }
  console.log(result)
  if (screenshots) {
    await mkdir('docs/screenshots', { recursive: true })
    await snapshot(browser, 'explorer')
    const comparison = async (page) => {
      await page.getByRole('button', { name: 'Compare study' }).click()
      await page.locator('.study-plot').waitFor()
    }
    const panel = { viewport: { width: 1280, height: 1130 } }
    await snapshot(browser, 'changes', panel, (page) => page.getByTestId('report-banner').click())
    await snapshot(browser, 'angle', panel, (page) => page.locator('.angle-control').click())
    await snapshot(browser, 'study', panel, comparison)
    await snapshot(
      browser,
      'planar-review',
      { viewport: { width: 1280, height: 1220 } },
      async (page) => {
        await comparison(page)
        await page.getByRole('button', { name: 'Planar roof', exact: true }).click()
      },
    )
    await snapshot(browser, 'comparison', {
      route: '?series=roof.planar.history&study=satellite&date=2017-03-01',
    })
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
    await snapshot(
      safari,
      'phone-study',
      { viewport: { width: 390, height: 844 }, isMobile: true },
      comparison,
    )
    await snapshot(safari, 'phone-comparison', {
      viewport: { width: 390, height: 844 },
      isMobile: true,
      route: '?series=roof.planar.history&study=satellite&date=2017-03-01',
    })
    await snapshot(safari, 'tablet', { viewport: { width: 820, height: 1180 }, isMobile: true })
  }
  if (errors.length) throw new Error(errors.join(', '))
  await writeFile(
    baseline ? '.review/comparison-performance.json' : '.review/performance.json',
    JSON.stringify(result, null, 2) + '\n',
  )
} finally {
  await browser?.close()
  await safari?.close()
  await control?.close()
  await server.close()
}
