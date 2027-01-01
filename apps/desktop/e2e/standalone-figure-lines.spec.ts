import { expect, test } from '@playwright/test'
import type {} from './review-controls'

const IMAGE = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a/bkAAAAASUVORK5CYII='
const SOURCE = `---\nchapters: true\nfigureTitle: 图\nfigPrefix: 图\n---\n# 5 Chapter {number=5}\nSee [-@fig:flow].\n![Flow caption](${IMAGE}){#fig:flow}\n![Second caption](${IMAGE}){#fig:second}\nAfter [@fig:second].\n\nInline ![icon](${IMAGE}) suffix.\n\n\x60\x60\x60md\n![Code](fake.png){#fig:fake}\n\x60\x60\x60`

test('renders and exports standalone figure lines without blank separators and updates incremental recognition', async ({ page }, testInfo) => {
  await page.goto('/e2e/app-harness.html')
  await expect(page.locator('.cm-content')).toContainText('Welcome')
  await page.addScriptTag({ type: 'module', url: '/e2e/review-controls.ts' })
  await page.waitForFunction(() => !!window.__reviewControls)
  await page.evaluate(source => { window.__reviewControls.setDocument(source); window.__reviewControls.select(source.length) }, SOURCE)
  await expect(page.locator('.omd-figure-caption')).toHaveCount(2)
  await expect(page.locator('.omd-figure-caption').first()).toContainText('5.1')
  await expect(page.locator('.omd-figure-caption').last()).toContainText('5.2')
  await expect(page.locator('.cm-content')).not.toContainText('??')
  await expect(page.locator('[data-figure-ref]')).toHaveText(['5.1', '图5.2'])
  await page.evaluate(() => window.__omdAppTest.runMenuCommand('export-docx'))
  await expect.poll(() => page.evaluate(() => ({ written: (window.__omdAppTest.wordExport()?.docxBase64.length ?? 0) > 1000, errors: window.__omdAppTest.errors() }))).toEqual({ written: true, errors: [] })
  expect(await page.evaluate(() => window.__omdAppTest.errors())).toEqual([])
  const at = SOURCE.indexOf('![Flow caption]')
  await page.evaluate(pos => { window.__reviewControls.select(pos); window.__reviewControls.type('Inline ') }, at)
  await expect(page.locator('.omd-figure-caption')).toHaveCount(1)
  await page.keyboard.press('ControlOrMeta+z')
  await page.evaluate(() => window.__reviewControls.select(window.__reviewControls.text().length))
  await expect(page.locator('.omd-figure-caption')).toHaveCount(2)
  await page.evaluate(source => window.__reviewControls.select(source.indexOf('fig:flow}') + 4), SOURCE)
  await expect(page.locator('.cm-content')).toContainText('{#fig:flow}')
  await page.getByRole('button', { name: 'Source mode', exact: true }).click()
  expect(await page.evaluate(() => window.__reviewControls.text())).toBe(SOURCE)
  await page.getByRole('button', { name: 'Live preview', exact: true }).click()
  await page.evaluate(() => window.__reviewControls.select(window.__reviewControls.text().length))
  await expect(page.locator('.omd-figure-caption')).toHaveCount(2)
  await page.screenshot({ path: testInfo.outputPath('standalone-figure-lines.png') })
})
