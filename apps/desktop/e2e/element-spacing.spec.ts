import { expect, test, type Page } from '@playwright/test'
import { SPACING_DOCUMENT, SPACING_IMAGE } from './element-spacing-fixture'
import type {} from './review-controls'

const SPACING = [
  ['Body paragraphs', 3, 5], ['Heading 1', 7, 11], ['Heading 2', 13, 17],
  ['Heading 3', 19, 23], ['Heading 4', 29, 31], ['Heading 5', 37, 41], ['Heading 6', 43, 47],
  ['Standalone formulas', 8, 10], ['Tables', 12, 14], ['Images', 16, 18],
  ['Table captions', 20, 22], ['Figure captions', 24, 26],
] as const

async function preferences(page: Page) {
  await page.evaluate(() => window.__omdAppTest.runMenuCommand('preferences'))
  await page.getByRole('tab', { name: 'Typography', exact: true }).click()
}
async function selectElement(page: Page, element: string) {
  const name = element.startsWith('Heading ') ? `H${element.slice(-1)}`
    : element === 'Tables' || element === 'Table captions' ? 'Tables'
    : element === 'Images' || element === 'Figure captions' ? 'Images' : element === 'Standalone formulas' ? 'Formulas' : 'Body'
  await page.getByRole('tablist', { name: 'Typography elements' }).getByRole('tab', { name, exact: true }).click()
}
async function fillSpace(page: Page, element: string, before: number, after: number) {
  await selectElement(page, element)
  await page.getByRole('spinbutton', { name: `${element}: space before (pt)`, exact: true }).fill(String(before * 0.75))
  await page.getByRole('spinbutton', { name: `${element}: space after (pt)`, exact: true }).fill(String(after * 0.75))
}
async function done(page: Page) { await page.getByRole('button', { name: 'Done', exact: true }).click() }

test.beforeEach(async ({ page }) => {
  await page.goto('/e2e/app-harness.html')
  await expect(page.locator('.editor-host:not([hidden]) .cm-content')).toContainText('Welcome')
  await page.addScriptTag({ type: 'module', url: '/e2e/review-controls.ts' })
  await page.waitForFunction(() => !!window.__reviewControls)
})

test('sets all 24 sides independently, adds adjacent spacing, and preserves source and formula DOM', async ({ page }, testInfo) => {
  await page.evaluate(source => window.__reviewControls.setDocument(source), SPACING_DOCUMENT)
  const content = page.locator('.editor-host:not([hidden]) .cm-content')
  await expect(content.locator('.omd-figure-caption')).toContainText('Figure caption')
  await expect(content.locator('.omd-math mjx-container')).toBeVisible()
  const math = await content.locator('.omd-math mjx-container').elementHandle()
  const initialImageGap = await content.evaluate(root => {
    const range = document.createRange(); range.selectNodeContents(root.querySelector('.omd-figure-caption')!)
    return range.getBoundingClientRect().top - root.querySelector('.omd-image')!.getBoundingClientRect().bottom
  })
  await preferences(page)
  await selectElement(page, 'Standalone formulas')
  await expect(page.getByText('Independent Elements', { exact: true })).toBeVisible()
  for (const [element, before, after] of SPACING) await fillSpace(page, element, before, after)
  await page.screenshot({ path: testInfo.outputPath('spacing-preferences.png') })
  await done(page)
  await expect(content.locator('.omd-body-first').first()).toHaveCSS('padding-top', '3px')
  await expect(content.locator('.omd-body-first').first()).toHaveCSS('padding-bottom', '5px')
  for (let level = 1; level <= 6; level++) {
    const [, before, after] = SPACING[level]
    await expect(content.locator(`.omd-h${level}`)).toHaveCSS('padding-top', `${before}px`)
    await expect(content.locator(`.omd-h${level}`)).toHaveCSS('padding-bottom', `${after}px`)
  }
  await expect(content.locator('.omd-math')).toHaveCSS('padding-top', '8px')
  await expect(content.locator('.omd-math')).toHaveCSS('padding-bottom', '10px')
  await expect(content.locator('.omd-table')).toHaveCSS('padding-top', '12px')
  await expect(content.locator('.omd-table')).toHaveCSS('padding-bottom', '14px')
  await expect(content.locator('.omd-table-caption')).toHaveCSS('padding-top', '20px')
  await expect(content.locator('.omd-table-caption')).toHaveCSS('padding-bottom', '22px')
  await expect(content.locator('.omd-image-line')).toHaveCSS('padding-top', '16px')
  await expect(content.locator('.omd-image-line')).toHaveCSS('padding-bottom', '26px')
  await expect(content.locator('.omd-figure-caption')).toHaveCSS('padding-top', '42px')
  const gaps = await content.evaluate(root => {
    const rect = (selector: string) => root.querySelector(selector)!.getBoundingClientRect()
    const body = rect('.omd-body-first'), next = root.querySelectorAll('.omd-body-first')[1].getBoundingClientRect()
    const caption = rect('.omd-table-caption'), table = rect('.omd-table .omd-block-body')
    const image = rect('.omd-image'), figureCaption = root.querySelector('.omd-figure-caption')!
    const range = document.createRange(); range.selectNodeContents(figureCaption)
    return { body: next.top + 3 - (body.bottom - 5), table: table.top - (caption.bottom - 22),
      image: range.getBoundingClientRect().top - image.bottom, figureRow: rect('.omd-image-line') }
  })
  expect(gaps.body).toBeCloseTo(8, 0)
  expect(gaps.table).toBeCloseTo(34, 0)
  expect(gaps.image - initialImageGap).toBeCloseTo(34, 0)
  expect(await math!.evaluate(node => node.isConnected)).toBe(true)
  expect(await page.evaluate(() => window.__reviewControls.text())).toBe(SPACING_DOCUMENT)
  await page.getByRole('button', { name: 'Source mode', exact: true }).click()
  await expect(content.locator('.omd-heading-before, .omd-image-line, .omd-body-text, .omd-table-caption')).toHaveCount(0)
  await page.getByRole('button', { name: 'Live preview', exact: true }).click()
  await expect(content.locator('.omd-h2')).toHaveCSS('padding-top', '13px')
  await page.evaluate(() => window.__omdAppTest.runMenuCommand('save'))
  expect(await page.evaluate(() => window.__omdAppTest.readDisk('/notes/welcome.md'))).toBe(SPACING_DOCUMENT)
  expect(await page.evaluate(() => window.__omdAppTest.settings().elementSpacingPt.h6)).toEqual({ before: 32.25, after: 35.25 })
  expect(await page.evaluate(() => window.__omdAppTest.errors())).toEqual([])
})

test('keeps wrapping inside paragraphs and headings, while arrows, caret and clicks use the text position', async ({ page }) => {
  const long = 'Wrapping text '.repeat(80)
  const source = `${long}\nManual second paragraph\n\n## ${long}\n\nTail`
  await page.evaluate(doc => window.__reviewControls.setDocument(doc), source)
  const content = page.locator('.editor-host:not([hidden]) .cm-content')
  const row = content.locator('.omd-body-first').first()
  const initialHeight = await row.evaluate(element => element.getBoundingClientRect().height)
  const initialHeadingHeight = await content.locator('.omd-h2').evaluate(element => element.getBoundingClientRect().height)
  await preferences(page)
  await fillSpace(page, 'Body paragraphs', 20, 25)
  await fillSpace(page, 'Heading 2', 30, 35)
  await done(page)
  const original = await row.evaluate(element => element.getBoundingClientRect().height)
  expect(original).toBeGreaterThan(100)
  expect(original - initialHeight).toBeCloseTo(45, 0)
  expect(await content.locator('.omd-h2').evaluate(element => element.getBoundingClientRect().height) - initialHeadingHeight).toBeCloseTo(65, 0)
  await expect(row).toHaveCSS('padding-top', '20px')
  await expect(row).toHaveCSS('padding-bottom', '25px')
  await page.evaluate(() => { window.__reviewControls.setDocument('Alpha longer line\n\nBeta longer line\n\nGamma longer line'); window.__reviewControls.select(3) })
  await page.keyboard.press('ArrowDown')
  expect(await page.evaluate(() => window.__reviewControls.head())).toBe(22)
  await page.keyboard.press('ArrowUp')
  expect(await page.evaluate(() => window.__reviewControls.head())).toBe(3)
  const textBox = await row.evaluate(element => { const range = document.createRange(); range.selectNodeContents(element); const rect = range.getBoundingClientRect(); return { x: rect.left, y: rect.top, height: rect.height } })
  await page.mouse.click(textBox.x + 30, textBox.y + textBox.height / 2)
  expect(await page.evaluate(() => window.__reviewControls.head())).toBeLessThan(18)
  const cursor = await page.locator('.editor-host:not([hidden]) .cm-cursor').first().boundingBox()
  expect(cursor).not.toBeNull()
  expect(cursor!.y).toBeGreaterThanOrEqual(textBox.y - 8)
  expect(cursor!.y).toBeLessThan(textBox.y + textBox.height)
  await page.keyboard.press('ControlOrMeta+a')
  const copied = await content.evaluate(element => { const transfer = new DataTransfer(); element.dispatchEvent(new ClipboardEvent('copy', { bubbles: true, cancelable: true, clipboardData: transfer })); return transfer.getData('text/plain') })
  expect(copied).toBe('Alpha longer line\n\nBeta longer line\n\nGamma longer line')
  await page.evaluate(() => { window.__reviewControls.setDocument('First'); window.__reviewControls.select(5) })
  await page.keyboard.press('Enter')
  await expect(content.locator('.cm-line').last()).toHaveCSS('padding-top', '20px')
  await expect(content.locator('.cm-line').last()).toHaveCSS('padding-bottom', '25px')
  await page.keyboard.insertText('New paragraph')
  expect(await page.evaluate(() => window.__reviewControls.text())).toBe('First\n\nNew paragraph')
})

test('preserves font-aware defaults, resets only spacing, and applies preferences to new tabs', async ({ page }) => {
  await preferences(page)
  await page.getByLabel('Font Size', { exact: true }).fill('13.5')
  await selectElement(page, 'Tables')
  await expect(page.getByRole('spinbutton', { name: 'Tables: space before (pt)' })).toHaveValue('10.8')
  const tableBefore = page.getByRole('spinbutton', { name: 'Tables: space before (pt)' })
  await tableBefore.fill('')
  await tableBefore.pressSequentially('6.5')
  await page.getByRole('spinbutton', { name: 'Tables: space after (pt)' }).fill('7.5')
  await selectElement(page, 'Body paragraphs')
  await page.getByLabel('Font Size', { exact: true }).fill('21')
  await selectElement(page, 'Tables')
  await expect(page.getByRole('spinbutton', { name: 'Tables: space before (pt)' })).toHaveValue('6.5')
  await page.getByRole('button', { name: 'Restore all spacing defaults' }).click()
  await expect(page.getByRole('spinbutton', { name: 'Tables: space before (pt)' })).toHaveValue('16.8')
  await selectElement(page, 'Body paragraphs')
  await expect(page.getByLabel('Font Size', { exact: true })).toHaveValue('21')
  await fillSpace(page, 'Body paragraphs', 6, 8)
  await done(page)
  await page.evaluate(() => window.__omdAppTest.runMenuCommand('new-tab'))
  await page.evaluate(() => window.__reviewControls.setDocument('First\n\nSecond'))
  const body = page.locator('.editor-host:not([hidden]) .omd-body-first').first()
  await expect(body).toHaveCSS('padding-top', '6px')
  await expect(body).toHaveCSS('padding-bottom', '8px')
  await page.getByRole('tab').filter({ hasText: 'welcome.md' }).click()
  expect(await page.evaluate(() => window.__omdAppTest.settings().fontSizePt)).toBe(21)
})

test('image and caption sides add once even for wrapped captions and missing images', async ({ page }) => {
  const caption = 'Long figure caption '.repeat(20)
  const source = `Before\n\n![${caption}](${SPACING_IMAGE}){#fig:wrapped}\n\nAfter\n\n![](data:image/png;base64,broken)\n\nTail`
  await page.evaluate(doc => window.__reviewControls.setDocument(doc), source)
  const content = page.locator('.editor-host:not([hidden]) .cm-content')
  await expect(content.locator('.omd-figure-caption')).toBeVisible()
  const before = await content.locator('.omd-image-line').first().evaluate(element => element.getBoundingClientRect().height)
  await preferences(page)
  await fillSpace(page, 'Images', 5, 7)
  await fillSpace(page, 'Figure captions', 11, 13)
  await done(page)
  const after = await content.locator('.omd-image-line').first().evaluate(element => element.getBoundingClientRect().height)
  expect(after - before).toBeCloseTo(28, 0)
  await expect(content.locator('.omd-figure-caption')).toHaveCSS('padding-top', '18px')
  await expect(content.locator('.omd-image-line').last()).toHaveCSS('padding-top', '5px')
  await expect(content.locator('.omd-image-line').last()).toHaveCSS('padding-bottom', '7px')
  expect(await page.evaluate(() => window.__reviewControls.text())).toBe(source)
})

test('scrolls and types responsively in a windowed document with nonzero paragraph spacing', async ({ page }) => {
  const errors: string[] = []
  page.on('console', message => { if (message.type() === 'error' || message.type() === 'warning') errors.push(message.text()) })
  page.on('pageerror', error => errors.push(error.message))
  const source = Array.from({ length: 1200 }, (_, index) => `Paragraph ${index}: ${'Ordinary scientific prose. '.repeat(5)}`).join('\n\n')
  await page.evaluate(doc => window.__reviewControls.setDocument(doc), source)
  await preferences(page)
  await fillSpace(page, 'Body paragraphs', 12, 18)
  await done(page)
  await page.evaluate(doc => window.__reviewControls.select(doc.indexOf('Paragraph 900:') + 15), source)
  const paragraph = page.locator('.editor-host:not([hidden]) .omd-body-first').filter({ hasText: /^Paragraph 900:/ })
  await expect(paragraph).toBeInViewport()
  await expect(paragraph).toHaveCSS('padding-top', '12px')
  const timing = await page.evaluate(async () => {
    const times: number[] = []
    for (let i = 0; i < 60; i++) {
      times.push(window.__reviewControls.type('x'))
      await new Promise(resolve => setTimeout(resolve, 0))
    }
    times.sort((a, b) => a - b)
    return { p50: times[30], p95: times[57] }
  })
  console.info('Live element spacing typing (ms):', timing)
  expect(timing.p95).toBeLessThan(16)
  await page.evaluate(() => window.__reviewControls.select(window.__reviewControls.text().indexOf('Paragraph 1199:')))
  await expect(page.locator('.editor-host:not([hidden]) .omd-body-first').filter({ hasText: /^Paragraph 1199:/ })).toBeInViewport()
  await page.locator('.editor-host:not([hidden]) .cm-scroller').evaluate(element => { element.scrollTop = 0 })
  await expect(page.locator('.editor-host:not([hidden]) .omd-body-first').filter({ hasText: /^Paragraph 0:/ })).toBeInViewport()
  await page.evaluate(() => window.__reviewControls.select(window.__reviewControls.text().indexOf('Paragraph 1199:')))
  await expect(page.locator('.editor-host:not([hidden]) .omd-body-first').filter({ hasText: /^Paragraph 1199:/ })).toBeInViewport()
  await page.evaluate(() => {
    window.__reviewControls.select(0)
    window.__reviewControls.setDocument('Replacement source')
  })
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  await expect(page.locator('.editor-host:not([hidden]) .omd-body-first')).toHaveText('Replacement source')
  await expect(page.locator('.editor-host:not([hidden]) .omd-body-first')).toBeInViewport()
  expect(errors).toEqual([])
  expect(await page.evaluate(() => window.__omdAppTest.errors())).toEqual([])
})
