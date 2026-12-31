import { expect, test, type Locator, type Page } from '@playwright/test'
import { SPACING_IMAGE } from './element-spacing-fixture'
import type {} from './review-controls'

const SOURCE = `# Heading\nBody paragraph\n\nTable: 表格标题 Table caption {#tbl:a}\n| Header 中文 | Right |\n|:---|---:|\n| Cell 中文 English<br>Second line | $S_1^s$ |\n\n![图片标题 Figure caption](${SPACING_IMAGE}){#fig:a}\n\nTail`
async function start(page: Page) {
  await page.goto('/e2e/app-harness.html')
  await expect(page.locator('.cm-content')).toContainText('Welcome')
  await page.addScriptTag({ type: 'module', url: '/e2e/review-controls.ts' })
  await page.waitForFunction(() => !!window.__reviewControls)
  await page.evaluate(doc => { window.__reviewControls.setDocument(doc); window.__reviewControls.select(doc.length) }, SOURCE)
  await expect(page.locator('.omd-figure-caption')).toContainText('Figure caption')
}
async function preferences(page: Page, tab: 'Tables' | 'Images') {
  await page.evaluate(() => window.__omdAppTest.runMenuCommand('preferences'))
  await page.getByRole('tab', { name: 'Typography', exact: true }).click()
  await page.getByRole('tab', { name: tab, exact: true }).click()
}
async function setFields(group: Locator, size: number, align: string, pitch: number, before: number, after: number, title: string) {
  await group.getByLabel('Font Size', { exact: true }).fill(String(size))
  await group.getByLabel('Alignment', { exact: true }).selectOption(align)
  await group.getByLabel('Line Height', { exact: true }).selectOption('exact')
  await group.getByLabel('At', { exact: true }).fill(String(pitch))
  await group.getByRole('radio', { name: '2 characters', exact: true }).click()
  await group.getByRole('spinbutton', { name: `${title}: space before (pt)`, exact: true }).fill(String(before))
  await group.getByRole('spinbutton', { name: `${title}: space after (pt)`, exact: true }).fill(String(after))
}
async function close(page: Page) { await page.getByRole('button', { name: 'Done', exact: true }).click() }

test('sets all three object groups independently, preserves table editing and retains Markdown', async ({ page }, testInfo) => {
  await start(page)
  await expect(page.locator('.omd-table td').first()).toHaveCSS('text-align', 'left')
  await expect(page.locator('.omd-table td').last()).toHaveCSS('text-align', 'right')
  const initial = await page.locator('.omd-table table').evaluate(el => ({ size: parseFloat(getComputedStyle(el).fontSize), pitch: parseFloat(getComputedStyle(el).lineHeight) }))
  expect(initial.size).toBeCloseTo(16 * 0.93, 2)
  expect(initial.pitch).toBeCloseTo(16 * 0.93 * 1.6, 2)
  await preferences(page, 'Tables')
  const contents = page.getByRole('group', { name: 'Table contents', exact: true })
  const caption = page.getByRole('group', { name: 'Table captions', exact: true })
  await expect(contents.getByLabel('Alignment', { exact: true })).toHaveValue('document')
  await setFields(contents, 15, 'center', 24, 3.25, 5.5, 'Table contents')
  await contents.getByLabel('Chinese Font', { exact: false }).click()
  await page.getByRole('option', { name: 'FangSong', exact: true }).click()
  await contents.getByLabel('Western Font', { exact: false }).click()
  await page.getByRole('option', { name: 'Times New Roman', exact: true }).click()
  await setFields(caption, 16.5, 'right', 27, 7.5, 9, 'Table captions')
  await close(page)
  await preferences(page, 'Images')
  await setFields(page.getByRole('group', { name: 'Figure captions', exact: true }), 18, 'left', 30, 6, 10.5, 'Figure captions')
  await page.screenshot({ path: testInfo.outputPath('figure-caption-settings.png') })
  await close(page)
  const table = page.locator('.omd-table table')
  await expect(table).toHaveCSS('font-size', '20px')
  await expect(table).toHaveCSS('line-height', '32px')
  await expect(page.locator('.omd-table td').last()).toHaveCSS('text-align', 'center')
  expect(await page.locator('.omd-table td').first().evaluate(el => parseFloat(getComputedStyle(el).paddingTop))).toBeCloseTo((4.5 + 3.25) * 4 / 3, 3)
  await expect(page.locator('.omd-table-caption')).toHaveCSS('font-size', '22px')
  await expect(page.locator('.omd-table-caption')).toHaveCSS('text-align', 'right')
  await expect(page.locator('.omd-figure-caption')).toHaveCSS('font-size', '24px')
  await expect(page.locator('.omd-figure-caption')).toHaveCSS('text-align', 'left')
  await expect(page.locator('.omd-figure-caption')).toHaveCSS('line-height', '40px')
  await expect(page.locator('.omd-body-first').first()).toHaveCSS('font-size', '16px')
  await page.locator('.omd-table td').first().click()
  await expect(page.locator('.omd-table-cell-view')).toHaveCSS('font-size', '20px')
  await expect(page.locator('.omd-table-cell-view')).toHaveCSS('line-height', '32px')
  await page.keyboard.press('End')
  await page.keyboard.insertText('X')
  await page.keyboard.press('Escape')
  expect(await page.evaluate(() => window.__reviewControls.text())).toContain('X')
  await page.keyboard.press('ControlOrMeta+z')
  expect(await page.evaluate(() => window.__reviewControls.text())).toBe(SOURCE)
  await preferences(page, 'Tables')
  await expect(contents.getByLabel('Font Size', { exact: true })).toHaveValue('15')
  await expect(caption.getByLabel('Font Size', { exact: true })).toHaveValue('16.5')
  await contents.getByLabel('Alignment', { exact: true }).selectOption('document')
  await close(page)
  await expect(page.locator('.omd-table td').first()).toHaveCSS('text-align', 'left')
  await expect(page.locator('.omd-table td').last()).toHaveCSS('text-align', 'right')
  await page.getByRole('button', { name: 'Source mode', exact: true }).click()
  expect(await page.evaluate(() => window.__reviewControls.text())).toBe(SOURCE)
  expect(await page.evaluate(() => window.__omdAppTest.errors())).toEqual([])
})

test('uses each caption and table font natural line height for presets', async ({ page }) => {
  await start(page)
  await preferences(page, 'Tables')
  for (const [tab, name, selector] of [['Tables', 'Table contents', '.omd-table table'], ['Tables', 'Table captions', '.omd-table-caption'], ['Images', 'Figure captions', '.omd-figure-caption']] as const) {
    await page.getByRole('tab', { name: tab, exact: true }).click()
    const group = page.getByRole('group', { name, exact: true })
    await group.getByLabel('Font Size', { exact: true }).fill('15')
    for (const [kind, factor] of [['single', 1], ['oneAndHalf', 1.5], ['double', 2]] as const) {
      await group.getByLabel('Line Height', { exact: true }).selectOption(kind)
      await expect.poll(() => page.locator(selector).evaluate((el, multiplier) => {
        const style = getComputedStyle(el), probe = document.createElement('div')
        probe.style.cssText = `position:absolute;visibility:hidden;white-space:pre;line-height:normal;font-family:${style.fontFamily};font-size:${style.fontSize}`
        probe.textContent = '国Ag012\n国Ag012'; document.body.appendChild(probe)
        const height = probe.getBoundingClientRect().height / 2; probe.remove()
        return Math.abs(parseFloat(style.lineHeight) - height * multiplier)
      }, factor)).toBeLessThan(0.2)
    }
  }
  await close(page)
  expect(await page.evaluate(() => window.__reviewControls.text())).toBe(SOURCE)
})

test('global alignment locks both toolbars until column definitions are restored', async ({ page }) => {
  await start(page)
  const changeAlignment = async (value: string) => {
    await preferences(page, 'Tables')
    await page.getByRole('group', { name: 'Table contents', exact: true })
      .getByLabel('Alignment', { exact: true }).selectOption(value)
    await close(page)
  }
  const rendered = page.locator('.omd-table-toolbar')
  const floating = page.locator('.omd-table-toolbar-floating')
  const checkLocked = async (bar: Locator) => {
    await expect(bar).toBeVisible()
    await expect(bar.locator('[data-act^="align-"]:disabled')).toHaveCount(3)
    await expect(bar.locator('.omd-table-tool-active')).toHaveCount(0)
    await expect(bar.locator('[data-act="insert-col"]')).toBeEnabled()
  }
  await changeAlignment('center')
  await page.locator('.omd-table th').last().hover()
  await checkLocked(rendered)
  await expect(page.locator('.omd-table td').last()).toHaveCSS('text-align', 'center')
  await page.locator('.omd-table .omd-block-edit').click()
  await checkLocked(floating)
  await changeAlignment('document')
  await expect(floating.locator('[data-act^="align-"]:enabled')).toHaveCount(3)
  await page.evaluate(() => window.__reviewControls.select(window.__reviewControls.text().length))
  await page.locator('.omd-table th').last().hover()
  await expect(rendered.locator('[data-act="align-right"]')).toHaveClass(/omd-table-tool-active/)
  await expect(page.locator('.omd-table td').last()).toHaveCSS('text-align', 'right')
  expect(await page.evaluate(() => window.__reviewControls.text())).toBe(SOURCE)
})
