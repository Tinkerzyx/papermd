import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

test('groups typography in eleven usable segments and keeps writing assistance in Editor', async ({ page }, testInfo) => {
  await page.goto('/e2e/app-harness.html')
  await expect(page.locator('.cm-content')).toContainText('Welcome')
  await page.evaluate(() => window.__omdAppTest.runMenuCommand('preferences'))
  await page.getByRole('tab', { name: 'Editor', exact: true }).click()
  await expect(page.getByLabel('Spellcheck', { exact: true })).toBeVisible()
  await expect(page.getByLabel('Font Size', { exact: true })).toHaveCount(0)
  await page.getByRole('tab', { name: 'Typography', exact: true }).click()
  const segments = page.getByRole('tablist', { name: 'Typography elements' })
  await expect(page.getByRole('tab', { name: 'Typography', exact: true }).locator('svg.lucide-text-initial')).toBeVisible()
  await expect(segments.getByRole('tab')).toHaveText(['General', 'Body', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'Tables', 'Images', 'Formulas'])
  const bounds = await segments.getByRole('tab').evaluateAll(elements => elements.map(element => {
    const rect = element.getBoundingClientRect()
    return { top: rect.top, bottom: rect.bottom, right: rect.right }
  }))
  expect(new Set(bounds.map(rect => rect.top)).size).toBe(1)
  expect(bounds.at(-1)!.right).toBeLessThanOrEqual((await segments.boundingBox())!.x + (await segments.boundingBox())!.width)
  await page.getByLabel('Font Size', { exact: true }).fill('15')
  await segments.getByRole('tab', { name: 'General', exact: true }).click()
  await expect(page.getByRole('switch', { name: 'Document line grid', exact: true })).toBeVisible()
  await segments.getByRole('tab', { name: 'Formulas', exact: true }).click()
  await expect(page.getByRole('switch', { name: 'Document line grid', exact: true })).toHaveCount(0)
  const formulaBefore = page.getByRole('spinbutton', { name: 'Standalone formulas: space before (pt)' })
  await formulaBefore.fill('8')
  expect(await formulaBefore.evaluate(el => parseFloat(getComputedStyle(el).width))).toBeLessThan(50)
  await segments.getByRole('tab', { name: 'H1', exact: true }).click()
  await page.getByRole('spinbutton', { name: 'Heading 1: space before (pt)' }).fill('9')
  await segments.getByRole('tab', { name: 'H1', exact: true }).press('End')
  await expect(segments.getByRole('tab', { name: 'Formulas', exact: true })).toBeFocused()
  await expect(formulaBefore).toBeVisible()
  await segments.getByRole('tab', { name: 'Formulas', exact: true }).press('ArrowLeft')
  await expect(page.getByRole('spinbutton', { name: 'Figure captions: space after (pt)' })).toBeVisible()
  await segments.getByRole('tab', { name: 'Images', exact: true }).press('ArrowLeft')
  await expect(segments.getByRole('tab', { name: 'Tables', exact: true })).toBeFocused()
  await expect(page.getByRole('spinbutton', { name: 'Table captions: space after (pt)' })).toBeVisible()
  await page.getByRole('spinbutton', { name: 'Table captions: space after (pt)' }).fill('7')
  await page.screenshot({ path: testInfo.outputPath('typography-tables.png') })
  expect((await new AxeBuilder({ page }).include('.settings-modal').analyze()).violations).toEqual([])
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  const settings = await page.evaluate(() => window.__omdAppTest.settings())
  expect(settings.fontSizePt).toBe(15)
  expect(settings.elementSpacingPt.formula.before).toBe(8)
  expect(settings.elementSpacingPt.h1.before).toBe(9)
  expect(settings.elementSpacingPt.tableCaption.after).toBe(7)
  await page.evaluate(() => window.__omdAppTest.runMenuCommand('preferences'))
  await page.getByRole('tab', { name: 'Typography', exact: true }).click()
  await expect(page.getByLabel('Font Size', { exact: true })).toHaveValue('15')
  await segments.getByRole('tab', { name: 'Tables', exact: true }).click()
  await expect(page.getByRole('spinbutton', { name: 'Table captions: space after (pt)' })).toHaveValue('7')
  expect(await page.evaluate(() => window.__omdAppTest.errors())).toEqual([])
})

test('keeps the segmented row accessible in a narrow preferences window', async ({ page }) => {
  await page.setViewportSize({ width: 560, height: 740 })
  await page.goto('/e2e/app-harness.html')
  await expect(page.locator('.cm-content')).toContainText('Welcome')
  await page.evaluate(() => window.__omdAppTest.runMenuCommand('preferences'))
  await page.getByRole('tab', { name: 'Typography', exact: true }).click()
  const segments = page.getByRole('tablist', { name: 'Typography elements' })
  await segments.getByRole('tab', { name: 'Body', exact: true }).press('End')
  const images = segments.getByRole('tab', { name: 'Formulas', exact: true })
  await expect(images).toBeFocused()
  await expect(images).toBeInViewport()
  await expect(page.getByRole('spinbutton', { name: 'Standalone formulas: space before (pt)' })).toBeVisible()
  const overflow = await page.locator('.settings-modal').evaluate(element => element.scrollWidth - element.clientWidth)
  expect(overflow).toBeLessThanOrEqual(1)
})

test('renders the requested Chinese navigation and element labels', async ({ page }, testInfo) => {
  await page.goto('/e2e/app-harness.html')
  await expect(page.locator('.cm-content')).toContainText('Welcome')
  await page.evaluate(() => window.__omdAppTest.runMenuCommand('preferences'))
  await page.getByLabel('Language', { exact: true }).selectOption('zh')
  await page.getByRole('tab', { name: '排版', exact: true }).click()
  const segments = page.getByRole('tablist', { name: '排版元素' })
  await expect(segments.getByRole('tab')).toHaveText(['通用', '正文', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', '表格', '图片', '公式'])
  await page.screenshot({ path: testInfo.outputPath('typography-body-zh.png') })
  await segments.getByRole('tab', { name: '图片', exact: true }).click()
  await expect(page.getByRole('spinbutton', { name: '图片标题：段后（pt）' })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('typography-images-zh.png') })
})


test('uses 3.5-character content widths for every point input without limiting numeric values', async ({ page }, info) => {
  await page.goto('/e2e/app-harness.html')
  await expect(page.locator('.cm-content')).toContainText('Welcome')
  await page.evaluate(() => window.__omdAppTest.runMenuCommand('preferences'))
  await page.getByRole('tab', { name: 'Typography', exact: true }).click()
  const tabs = page.getByRole('tablist', { name: 'Typography elements' })
  for (const name of ['General', 'Body', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'Tables', 'Images', 'Formulas']) {
    await tabs.getByRole('tab', { name, exact: true }).click()
    const widths = await page.getByRole('tabpanel', { name, exact: true }).locator('input[type="number"]').evaluateAll(inputs => inputs
      .filter(input => input.nextElementSibling?.textContent?.trim() === 'pt')
      .map(input => {
        const css = getComputedStyle(input)
        const canvas = document.createElement('canvas'), context = canvas.getContext('2d')!
        context.font = `${css.fontSize} ${css.fontFamily}`
        const contentWidth = input.getBoundingClientRect().width - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight) - parseFloat(css.borderLeftWidth) - parseFloat(css.borderRightWidth)
        return { contentWidth, expectedWidth: context.measureText('0').width * 3.5, textAlign: css.textAlign }
      }))
    expect(widths.length).toBeGreaterThan(0)
    for (const width of widths) {
      expect(Math.abs(width.contentWidth - width.expectedWidth)).toBeLessThanOrEqual(1)
      expect(width.textAlign).toBe('center')
    }
  }
  await tabs.getByRole('tab', { name: 'Body', exact: true }).click()
  const font = page.getByLabel('Font Size', { exact: true })
  await font.fill('15.6')
  await page.getByLabel('Line Height', { exact: true }).selectOption('exact')
  const at = page.getByLabel('At', { exact: true })
  await at.fill('123')
  await at.press('Tab')
  await expect(at).toHaveValue('123')
  expect(await font.evaluate(el => el.clientWidth)).toEqual(await at.evaluate(el => el.clientWidth))
  await page.screenshot({ path: info.outputPath('point-inputs.png') })
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  const settings = await page.evaluate(() => window.__omdAppTest.settings())
  expect(settings.fontSizePt).toBe(15.6)
  expect(settings.paragraphLineSpacing).toEqual({ kind: 'exact', pt: 123 })
})


test('shows persisted Chinese and Western fonts immediately without opening a font picker', async ({ page }) => {
  await page.goto('/e2e/app-harness.html?savedFonts=1')
  await expect(page.locator('.cm-content')).toContainText('Welcome')
  await page.evaluate(() => window.__omdAppTest.runMenuCommand('preferences'))
  await page.getByRole('tab', { name: 'Typography', exact: true }).click()
  const tabs = page.getByRole('tablist', { name: 'Typography elements' })
  for (const name of ['Body', 'H1', 'Tables', 'Images']) {
    await tabs.getByRole('tab', { name, exact: true }).click()
    const labels = await page.locator('.font-picker-trigger').allTextContents()
    expect(labels.length).toBeGreaterThanOrEqual(2)
    expect(labels).toEqual(Array.from({ length: labels.length }, (_, index) => index % 2 ? 'Times New Roman' : 'FangSong'))
    await expect(page.getByRole('listbox')).toHaveCount(0)
    for (const picker of await page.locator('.font-picker-trigger').all()) await expect(picker).toHaveCSS('text-align', 'center')
  }
  const settings = await page.evaluate(() => window.__omdAppTest.settings())
  expect(settings.chineseFontFamily).toBe("'FangSong'")
  expect(settings.westernFontFamily).toBe("'Times New Roman'")
  expect(await page.evaluate(() => window.__omdAppTest.errors())).toEqual([])
})


test('matches the font search top corners to the popover bottom corners', async ({ page }, info) => {
  await page.goto('/e2e/app-harness.html')
  await expect(page.locator('.cm-content')).toContainText('Welcome')
  await page.evaluate(() => window.__omdAppTest.runMenuCommand('preferences'))
  await page.getByRole('tab', { name: 'Typography', exact: true }).click()
  await page.getByLabel('Chinese Font', { exact: false }).click()
  const search = page.getByRole('textbox', { name: 'Search fonts…', exact: true })
  await expect(search).toBeVisible()
  const corners = await search.evaluate(el => {
    const css = getComputedStyle(el), panel = getComputedStyle(el.parentElement!)
    return { left: css.borderTopLeftRadius, right: css.borderTopRightRadius,
      bottomLeft: css.borderBottomLeftRadius, panelLeft: panel.borderBottomLeftRadius, panelRight: panel.borderBottomRightRadius }
  })
  expect(parseFloat(corners.left)).toBeGreaterThan(0)
  expect(corners.left).toBe(corners.panelLeft)
  expect(corners.right).toBe(corners.panelRight)
  expect(parseFloat(corners.bottomLeft)).toBe(0)
  await search.fill('FangSong')
  await expect(page.getByRole('option', { name: 'FangSong', exact: true })).toBeVisible()
  await page.screenshot({ path: info.outputPath('rounded-font-search.png') })
})
