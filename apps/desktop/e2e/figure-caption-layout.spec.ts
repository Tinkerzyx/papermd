import { expect, test } from '@playwright/test'
import { SPACING_IMAGE } from './element-spacing-fixture'
import type {} from './review-controls'

const FIGURE = `![示例传感器的信号拟合结果](${SPACING_IMAGE}){#fig:fit-demo}`
const SOURCE = `Before\n\n${FIGURE}\n\n## Following heading\n\nTail`

test.beforeEach(async ({ page }) => {
  await page.goto('/e2e/app-harness.html')
  await expect(page.locator('.editor-host:not([hidden]) .cm-content')).toContainText('Welcome')
  await page.addScriptTag({ type: 'module', url: '/e2e/review-controls.ts' })
  await page.waitForFunction(() => !!window.__reviewControls)
  await page.evaluate(source => {
    window.__reviewControls.setDocument(source)
    window.__reviewControls.select(source.length)
  }, SOURCE)
  await expect(page.locator('.omd-figure-caption')).toContainText('示例传感器的信号拟合结果')
  await page.locator('.omd-image').evaluate(async image => { await (image as HTMLImageElement).decode() })
})

test('the rendered figure ends at its caption without an extra caret row', async ({ page }, testInfo) => {
  const layout = await page.locator('.omd-figure-line').evaluate(line => {
    const caption = line.querySelector('.omd-figure-caption')!
    return { trailing: line.getBoundingClientRect().bottom - parseFloat(getComputedStyle(line).paddingBottom) - caption.getBoundingClientRect().bottom,
      height: line.getBoundingClientRect().height, captionHeight: caption.getBoundingClientRect().height }
  })
  expect(layout.trailing, JSON.stringify(layout)).toBeLessThan(2)
  expect(layout.trailing).toBeGreaterThanOrEqual(0)
  await page.screenshot({ path: testInfo.outputPath('figure-caption.png') })
  expect(await page.evaluate(() => window.__reviewControls.text())).toBe(SOURCE)
  expect(await page.evaluate(() => window.__omdAppTest.errors())).toEqual([])
})

test('editing the figure label reveals the complete source instead of an orphan attribute row', async ({ page }) => {
  await page.evaluate(source => window.__reviewControls.select(source.indexOf('fig:fit-demo') + 4), SOURCE)
  const line = page.locator('.editor-host:not([hidden]) .cm-line').filter({ hasText: '{#fig:fit-demo}' })
  await expect(line).toHaveText(FIGURE)
  await expect(line.locator('.omd-image-wrap, .omd-figure-caption')).toHaveCount(0)
  await page.keyboard.insertText('checked-')
  expect(await page.evaluate(() => window.__reviewControls.text())).toBe(SOURCE.replace('fig:fit-demo', 'fig:checked-fit-demo'))
  await page.keyboard.press('ControlOrMeta+z')
  expect(await page.evaluate(() => window.__reviewControls.text())).toBe(SOURCE)
  await page.evaluate(() => window.__reviewControls.select(window.__reviewControls.text().length))
  await expect(page.locator('.omd-figure-caption')).toHaveCount(1)
  await expect(page.locator('.omd-figure-line')).not.toContainText('{#fig:fit-demo}')
  await page.getByRole('button', { name: 'Source mode', exact: true }).click()
  await expect(page.locator('.editor-host:not([hidden]) .cm-line').filter({ hasText: '{#fig:fit-demo}' })).toHaveText(FIGURE)
  await page.getByRole('button', { name: 'Live preview', exact: true }).click()
  await expect(page.locator('.omd-figure-caption')).toHaveCount(1)
  expect(await page.evaluate(() => window.__reviewControls.text())).toBe(SOURCE)
  expect(await page.evaluate(() => window.__omdAppTest.errors())).toEqual([])
})
