import { expect, test, type Page } from '@playwright/test'
import type {} from './review-controls'

async function start(page: Page, source: string) {
  await page.goto('/e2e/app-harness.html')
  await expect(page.locator('.cm-content')).toContainText('Welcome')
  await page.addScriptTag({ type: 'module', url: '/e2e/review-controls.ts' })
  await page.waitForFunction(() => !!window.__reviewControls)
  await page.evaluate(doc => window.__reviewControls.setDocument(doc), source)
}
async function preferences(page: Page, level: number) {
  await page.evaluate(() => window.__omdAppTest.runMenuCommand('preferences'))
  await page.getByRole('tab', { name: 'Typography', exact: true }).click()
  await page.getByRole('tab', { name: `H${level}`, exact: true }).click()
}
async function done(page: Page) { await page.getByRole('button', { name: 'Done', exact: true }).click() }

test('keeps legacy heading geometry and edits all six levels independently', async ({ page }, testInfo) => {
  const source = Array.from({ length: 6 }, (_, i) => `${'#'.repeat(i + 1)} 标题 Heading ${i + 1}`).join('\n') + '\n\n正文 Body'
  await start(page, source)
  const scales = [1.8, 1.5, 1.25, 1.125, 1, 0.875]
  for (let level = 1; level <= 6; level++) {
    const row = page.locator(`.omd-h${level}`)
    await expect(row).toBeVisible()
    const before = await row.evaluate(el => ({ size: parseFloat(getComputedStyle(el).fontSize), pitch: parseFloat(getComputedStyle(el).lineHeight) }))
    expect(before.size).toBeCloseTo(16 * scales[level - 1], 2)
    expect(before.pitch).toBeCloseTo(16 * scales[level - 1] * 1.6, 2)
  }
  await preferences(page, 1)
  for (let level = 1; level <= 6; level++) {
    await page.getByRole('tab', { name: `H${level}`, exact: true }).click()
    await page.getByLabel('Font Size', { exact: true }).fill(String(25 - level))
    await page.getByLabel('Alignment', { exact: true }).selectOption(level % 2 ? 'center' : 'right')
    await page.getByLabel('Line Height', { exact: true }).selectOption('exact')
    await page.getByLabel('At', { exact: true }).fill(String(33 - level))
    await page.getByRole('radio', { name: '2 characters', exact: true }).click()
    await page.getByRole('spinbutton', { name: `Heading ${level}: space before (pt)`, exact: true }).fill(String(level))
    await page.getByRole('spinbutton', { name: `Heading ${level}: space after (pt)`, exact: true }).fill(String(level + 1))
    expect(await page.locator(`.omd-h${level}`).evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeCloseTo((25 - level) * 4 / 3, 2)
  }
  await page.screenshot({ path: testInfo.outputPath('heading-settings.png') })
  await done(page)
  for (let level = 1; level <= 6; level++) {
    const row = page.locator(`.omd-h${level}`)
    await expect(row).toHaveCSS('text-align', level % 2 ? 'center' : 'right')
    expect(await row.evaluate(el => parseFloat(getComputedStyle(el).lineHeight))).toBeCloseTo((33 - level) * 4 / 3, 2)
    expect(await row.evaluate(el => parseFloat(getComputedStyle(el).textIndent))).toBeGreaterThan(0)
  }
  await expect(page.locator('.omd-body-first').first()).toHaveCSS('font-size', '16px')
  await expect(page.locator('.omd-body-first').first()).toHaveCSS('text-align', 'left')
  await preferences(page, 2)
  await expect(page.getByLabel('Font Size', { exact: true })).toHaveValue('23')
  await done(page)
  await page.getByRole('button', { name: 'Source mode', exact: true }).click()
  expect(await page.evaluate(() => window.__reviewControls.text())).toBe(source)
  await expect(page.locator('.omd-h1')).toHaveCount(0)
  expect(await page.evaluate(() => window.__omdAppTest.errors())).toEqual([])
})

test('uses independent bilingual natural metrics for heading presets and wraps with stable caret and selection', async ({ page, browserName }, testInfo) => {
  const source = '## ' + '标题中文 Heading Ag012 '.repeat(50) + '\n\nBody'
  await start(page, source)
  await preferences(page, 2)
  await page.getByLabel('Chinese Font', { exact: false }).click()
  await page.getByRole('option', { name: 'FangSong', exact: true }).click()
  await page.getByLabel('Western Font', { exact: false }).click()
  await page.getByRole('option', { name: 'Times New Roman', exact: true }).click()
  await page.getByLabel('Font Size', { exact: true }).fill('18')
  for (const [kind, multiplier] of [['single', 1], ['oneAndHalf', 1.5], ['double', 2]] as const) {
    await page.getByLabel('Line Height', { exact: true }).selectOption(kind)
    await expect.poll(async () => page.locator('.omd-h2').evaluate((line, factor) => {
      const style = getComputedStyle(line)
      const probe = document.createElement('div')
      probe.style.cssText = `position:absolute;visibility:hidden;white-space:pre;line-height:normal;font-family:${style.fontFamily};font-weight:700;font-size:${style.fontSize}`
      probe.textContent = '国Ag012\n国Ag012'; document.body.appendChild(probe)
      const natural = probe.getBoundingClientRect().height / 2; probe.remove()
      return Math.abs(parseFloat(style.lineHeight) - natural * factor)
    }, multiplier)).toBeLessThan(0.2)
  }
  await page.getByRole('spinbutton', { name: 'Heading 2: space before (pt)', exact: true }).fill('7.5')
  await page.getByRole('spinbutton', { name: 'Heading 2: space after (pt)', exact: true }).fill('9')
  await done(page)
  if (browserName === 'chromium') {
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('DOM.enable'); await cdp.send('CSS.enable')
    const root = await cdp.send('DOM.getDocument')
    const node = await cdp.send('DOM.querySelector', { nodeId: root.root.nodeId, selector: '.omd-h2' })
    const fonts = await cdp.send('CSS.getPlatformFontsForNode', { nodeId: node.nodeId })
    expect(fonts.fonts.some(font => font.familyName === 'FangSong')).toBe(true)
    expect(fonts.fonts.some(font => font.familyName === 'Times New Roman')).toBe(true)
    await cdp.detach()
  }
  await page.evaluate(() => window.__reviewControls.select(3, 180))
  await expect.poll(() => page.locator('.cm-selectionBackground').count()).toBeGreaterThan(1)
  const geometry = await page.locator('.omd-h2').evaluate(line => {
    const box = line.getBoundingClientRect(), style = getComputedStyle(line), pitch = parseFloat(style.lineHeight)
    const contentTop = box.top + parseFloat(style.paddingTop)
    return { pitch, height: box.height, edges: [...document.querySelectorAll('.cm-selectionBackground')].flatMap(el => {
      const rect = el.getBoundingClientRect(); return [rect.top - contentTop, rect.bottom - contentTop]
    }) }
  })
  expect(geometry.height).toBeGreaterThan(geometry.pitch * 3)
  for (const edge of geometry.edges) expect(Math.abs(edge / geometry.pitch - Math.round(edge / geometry.pitch))).toBeLessThan(0.06)
  await page.evaluate(() => window.__reviewControls.select(5))
  await page.keyboard.press('ArrowDown')
  expect(await page.evaluate(() => window.__reviewControls.head())).toBeGreaterThan(5)
  await page.screenshot({ path: testInfo.outputPath('wrapped-heading.png') })
  expect(await page.evaluate(() => window.__reviewControls.text())).toBe(source)
  expect(await page.evaluate(() => window.__omdAppTest.errors())).toEqual([])
})
