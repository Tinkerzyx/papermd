import { expect, test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import type {} from './review-controls'

test('exports a native Word document using canonical point typography and chapter-based counters', async ({ page }, testInfo) => {
  await page.route('**/e2e/app-harness.html', async route => {
    const response = await route.fetch()
    await route.fulfill({ response, headers: { ...response.headers(), 'Content-Security-Policy': "connect-src 'self' asset: http://asset.localhost; img-src 'self' asset: http://asset.localhost data: https:" } })
  })
  await page.goto('/e2e/app-harness.html')
  await expect(page.locator('.cm-content')).toContainText('Welcome')
  await page.addScriptTag({ type: 'module', url: '/e2e/review-controls.ts' })
  await page.waitForFunction(() => !!window.__reviewControls)
  await page.evaluate(() => window.__omdAppTest.runMenuCommand('preferences'))
  await page.getByRole('tab', { name: 'Typography', exact: true }).click()
  const fontSize = page.getByLabel('Font Size', { exact: true })
  await fontSize.fill('')
  await fontSize.pressSequentially('13.5')
  await page.getByRole('spinbutton', { name: 'Body paragraphs: space before (pt)' }).fill('3.25')
  await page.getByRole('spinbutton', { name: 'Body paragraphs: space after (pt)' }).fill('5.5')
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  expect(await page.evaluate(() => document.documentElement.style.getPropertyValue('--omd-font-size'))).toBe('13.5pt')
  expect(await page.evaluate(() => window.__omdAppTest.settings().fontSizePt)).toBe(13.5)
  const plot = await page.evaluate(() => {
    const canvas = document.createElement('canvas'); canvas.width = 160; canvas.height = 80
    const ctx = canvas.getContext('2d')!; ctx.fillStyle = '#dfe4ee'; ctx.fillRect(0, 0, 160, 80)
    return canvas.toDataURL('image/png')
  })
  const source = `---\nchapters: true\nfigureTitle: 图\nfigPrefix: 图\ntableTitle: 表\ntblPrefix: 表\nfigureTemplate: '$$figureTitle$$$$i$$ $$t$$'\ntableTemplate: '$$tableTitle$$$$i$$ $$t$$'\n---\n# 5 科研论文测试 {#sec:five number=5}\n正文与 English：$S_1^s$，参见式 [-@eq:a]、图 [-@fig:a] 和表 [-@tbl:a]。\n这是另一个自然段，文献 [12] 保留普通文字。\n\n$$X_i^{\\mathrm{avg}}=\\frac{X_i^s}{\\delta_t}\\tag{99.3}\\label{eq:a}$$\n\n$$\\begin{aligned}a&=b+c\\\\d&=e\\end{aligned}\\label{eq:b}$$\n\nTable: 表格内公式与引用 {#tbl:a}\n| 变量 | 引用 |\n|---|---|\n| $S_1^s$ | [-@eq:b] |\n\n![图片标题](${plot}){#fig:a}\n\n{++新增的暗红色文字++}，[作者](https://example.test) 保持文字。\n\n# 6 下一章 {number=6}\n$$x+y\\label{eq:c}$$\n\n结束。`
  await page.evaluate(doc => { window.__reviewControls.setDocument(doc); window.__reviewControls.select(doc.length) }, source)
  await expect(page.locator('.omd-figure-caption')).toBeVisible()
  await page.evaluate(() => window.__omdAppTest.runMenuCommand('export-docx'))
  await expect.poll(() => page.evaluate(() => window.__omdAppTest.wordExport()?.docxBase64.length ?? 0)).toBeGreaterThan(1000)
  const result = await page.evaluate(() => window.__omdAppTest.wordExport())
  expect(result?.targetId).toBe('test-word-target')
  const file = testInfo.outputPath('word-export.docx')
  writeFileSync(file, Buffer.from(result!.docxBase64, 'base64'))
  await testInfo.attach('Word document', { path: file })
  expect(await page.evaluate(() => window.__reviewControls.text())).toBe(source)
  expect(await page.evaluate(() => window.__omdAppTest.errors())).toEqual([])
})

test('reports an unsupported equation without writing a misleading Word document', async ({ page }) => {
  await page.goto('/e2e/app-harness.html')
  await expect(page.locator('.cm-content')).toContainText('Welcome')
  await page.addScriptTag({ type: 'module', url: '/e2e/review-controls.ts' })
  await page.waitForFunction(() => !!window.__reviewControls)
  await page.evaluate(() => { window.__reviewControls.setDocument('$$\\notAWordFormula{x}$$'); window.__omdAppTest.runMenuCommand('export-docx') })
  await expect.poll(() => page.evaluate(() => window.__omdAppTest.errors().join('\n'))).toContain('Line 1: Formula conversion failed')
  expect(await page.evaluate(() => window.__omdAppTest.wordExport())).toBeNull()
})

test('embeds a CORS-enabled remote SVG without enabling remote fetch connections', async ({ page }) => {
  await page.route('**/e2e/app-harness.html', async route => {
    const response = await route.fetch()
    await route.fulfill({ response, headers: { ...response.headers(), 'Content-Security-Policy': "connect-src 'self'; img-src 'self' data: https:" } })
  })
  await page.route('https://word-export.test/plot.svg', route => route.fulfill({
    contentType: 'image/svg+xml', headers: { 'Access-Control-Allow-Origin': '*' },
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="80"><rect width="160" height="80" fill="blue"/></svg>',
  }))
  await page.goto('/e2e/app-harness.html')
  await expect(page.locator('.cm-content')).toContainText('Welcome')
  await page.addScriptTag({ type: 'module', url: '/e2e/review-controls.ts' })
  await page.waitForFunction(() => !!window.__reviewControls)
  await page.evaluate(() => {
    window.__reviewControls.setDocument('![Plot](https://word-export.test/plot.svg){#fig:remote}\n\nEnd')
    window.__omdAppTest.runMenuCommand('export-docx')
  })
  await expect.poll(() => page.evaluate(() => window.__omdAppTest.wordExport()?.docxBase64.length ?? 0)).toBeGreaterThan(1000)
  expect(await page.evaluate(() => window.__omdAppTest.errors())).toEqual([])
})
