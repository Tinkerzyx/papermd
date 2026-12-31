import { expect, test } from '@playwright/test'
import type {} from './review-controls'

test('reload disk refreshes overwritten same-path images, hover preview and inspection', async ({ page }) => {
  let width = 120
  const requests: string[] = []
  // Emulate the native asset URL converter, retaining query-based browser cache behavior.
  await page.addInitScript(() => {
    Object.assign(window, { __TAURI_INTERNALS__: { convertFileSrc: () => `${location.origin}/cached-chart.svg` } })
  })
  await page.route('**/cached-chart.svg*', route => {
    requests.push(route.request().url())
    return route.fulfill({ contentType: 'image/svg+xml', headers: { 'Cache-Control': 'public, max-age=3600' },
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="80"><rect width="100%" height="100%" fill="${width === 120 ? 'red' : 'blue'}"/></svg>` })
  })
  await page.goto('/e2e/app-harness.html')
  await expect(page.locator('.cm-content')).toContainText('Welcome')
  await page.addScriptTag({ type: 'module', url: '/e2e/review-controls.ts' })
  await page.waitForFunction(() => !!window.__reviewControls)
  const doc = 'See [@fig:chart].\n\n![Chart](assets/chart.svg){#fig:chart}\n\n| Image |\n|---|\n| ![Cell](assets/chart.svg) |\n\nTail'
  await page.evaluate(source => { window.__reviewControls.setDocument(source); window.__reviewControls.select(source.length) }, doc)
  await page.evaluate(() => window.__omdAppTest.runMenuCommand('save'))
  const image = page.locator('.editor-host:not([hidden]) img.omd-image').first()
  await expect.poll(() => image.evaluate(el => (el as HTMLImageElement).naturalWidth)).toBe(120)
  const originalSrc = await image.getAttribute('src')
  width = 240
  const external = doc + '\n\nChanged externally.'
  await page.evaluate(({ external, doc }) => {
    window.__omdAppTest.setDiskExternal('/notes/welcome.md', external)
    window.__reviewControls.setDocument(doc + '\n\nLocal change.')
    window.__reviewControls.select(window.__reviewControls.text().length)
    window.__omdAppTest.runMenuCommand('save')
  }, { external, doc })
  const banner = page.locator('.save-conflict-banner')
  await expect(banner).toBeVisible()
  await banner.getByRole('button', { name: 'Reload disk', exact: true }).click()
  await expect(banner).toHaveCount(0)
  await page.evaluate(() => window.__reviewControls.select(window.__reviewControls.text().length))
  await expect.poll(() => image.evaluate(el => (el as HTMLImageElement).naturalWidth)).toBe(240)
  await expect.poll(() => page.locator('.omd-table td img').evaluate(el => (el as HTMLImageElement).naturalWidth)).toBe(240)
  expect(await image.getAttribute('src')).not.toBe(originalSrc)
  expect(new Set(requests).size).toBeGreaterThanOrEqual(2)
  expect(await page.evaluate(() => window.__reviewControls.text())).toBe(external)
  await page.locator('[data-figure-ref]').hover()
  await expect.poll(() => page.locator('.omd-figure-preview img').evaluate(el => (el as HTMLImageElement).naturalWidth)).toBe(240)
  await page.mouse.move(1000, 600)
  await image.click()
  await expect.poll(() => page.locator('.media-lightbox img').evaluate(el => (el as HTMLImageElement).naturalWidth)).toBe(240)
  expect(await page.evaluate(() => window.__omdAppTest.errors())).toEqual([])
})
