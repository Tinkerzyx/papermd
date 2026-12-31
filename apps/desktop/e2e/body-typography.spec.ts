import { expect, test } from "@playwright/test"

test("body settings separate CJK and Western fonts and keep standalone math unindented", async ({ page }) => {
  await page.goto('/e2e/app-harness.html')
  const editor = page.locator('.editor-host:not([hidden]) .cm-content')
  await expect(editor).toContainText('Welcome')
  await editor.locator('.cm-line').first().click()
  await page.keyboard.press('ControlOrMeta+a')
  const source = '# Heading\n\n中文正文 ABC English' + '自动折行测试文字'.repeat(50) + '\n手动换行正文。\n$x+y$\n纯公式之后的正文。\n\n$x+y$\n\n$$\nx+y\n$$\n\n| 中文表头 English | 数值 Value |\n|---|---|\n| 中文表格 ABC English | 10 |\n\nTail'
  await page.keyboard.insertText(source)
  await page.evaluate(() => window.__omdAppTest.runMenuCommand('preferences'))
  await page.getByRole('tab', { name: 'Typography', exact: true }).click()
  await expect(page.getByText('Body Typography', { exact: true })).toBeVisible()
  await page.getByLabel('Chinese Font', { exact: false }).click()
  await page.getByRole('option', { name: 'FangSong', exact: true }).click()
  await page.getByLabel('Western Font', { exact: false }).click()
  await page.getByRole('option', { name: 'Times New Roman', exact: true }).click()
  await page.getByRole('radio', { name: '2 characters', exact: true }).click()
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  const body = editor.locator('.omd-body-first').filter({ hasText: '中文正文' })
  await expect(body).toHaveCSS('text-indent', '32px')
  const wrap = await body.evaluate(el => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    let firstTop: number | null = null
    let firstX = 0
    let nextX: number | null = null
    while (walker.nextNode()) {
      const text = walker.currentNode
      for (let i = 0; i < (text.textContent?.length ?? 0); i++) {
        const range = document.createRange()
        range.setStart(text, i)
        range.setEnd(text, i + 1)
        const rect = range.getBoundingClientRect()
        if (firstTop === null) { firstTop = rect.top; firstX = rect.left }
        else if (rect.top > firstTop + 4) { nextX = rect.left; break }
      }
      if (nextX !== null) break
    }
    return { firstX, nextX }
  })
  expect(wrap.nextX).not.toBeNull()
  expect(wrap.firstX - wrap.nextX!).toBeCloseTo(32, 0)
  await expect(editor.locator('.cm-line').filter({ hasText: /^手动换行正文。$/ })).toHaveCSS('text-indent', '32px')
  await expect(editor.locator('.cm-line').filter({ hasText: /^纯公式之后的正文。$/ })).toHaveCSS('text-indent', '32px')
  await expect(body).toHaveCSS('font-family', /OMDBodyChinese.*Times New Roman/)
  await expect(editor.locator('.omd-h1')).toHaveCSS('text-indent', '0px')
  await expect(page.locator('.omd-math .omd-block-body')).toHaveCSS('text-indent', '0px')
  await expect(editor.locator('.omd-body-text').filter({ has: page.locator('.omd-inline-math') }).first()).toHaveCSS('text-indent', '0px')
  await expect(page.locator('.omd-table td').first()).toHaveCSS('font-family', /OMDBodyChinese.*Times New Roman/)
  const cjkFace = await page.locator('#omd-body-font-face').textContent()
  expect(cjkFace).toContain("local('FangSong')")
  expect(cjkFace).toContain('unicode-range:U+2E80-9FFF')
  await page.evaluate(() => document.fonts.ready)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('DOM.enable')
  await cdp.send('CSS.enable')
  const root = await cdp.send('DOM.getDocument')
  const node = await cdp.send('DOM.querySelector', { nodeId: root.root.nodeId, selector: '.omd-body-first' })
  const fonts = await cdp.send('CSS.getPlatformFontsForNode', { nodeId: node.nodeId })
  console.info('Actual body fonts:', fonts.fonts.map(font => `${font.familyName}: ${font.glyphCount}`))
  expect(fonts.fonts.some(font => font.familyName === 'FangSong')).toBe(true)
  expect(fonts.fonts.some(font => font.familyName === 'Times New Roman')).toBe(true)
  const cellNode = await cdp.send('DOM.querySelector', { nodeId: root.root.nodeId, selector: '.omd-table td' })
  const cellFonts = await cdp.send('CSS.getPlatformFontsForNode', { nodeId: cellNode.nodeId })
  expect(cellFonts.fonts.some(font => font.familyName === 'FangSong')).toBe(true)
  expect(cellFonts.fonts.some(font => font.familyName === 'Times New Roman')).toBe(true)
  await page.locator('.omd-table td').first().click()
  await expect(page.locator('.omd-table-cell-view').filter({ hasText: '中文表格' }).first()).toHaveCSS('font-family', /OMDBodyChinese.*Times New Roman/)
  await cdp.detach()
  await page.screenshot({ path: test.info().outputPath('papermd-body-typography.png') })
  await page.evaluate(() => window.__omdAppTest.runMenuCommand('preferences'))
  await page.getByRole('tab', { name: 'Typography', exact: true }).click()
  await page.getByRole('radio', { name: '4 characters', exact: true }).click()
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await expect(body).toHaveCSS('text-indent', '64px')
  await page.evaluate(() => window.__omdAppTest.runMenuCommand('preferences'))
  await page.getByRole('tab', { name: 'Typography', exact: true }).click()
  await page.getByRole('radio', { name: 'None', exact: true }).click()
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await expect(body).toHaveCSS('text-indent', '0px')
  await page.evaluate(() => window.__omdAppTest.runMenuCommand('save'))
  const stored = await page.evaluate(() => window.__omdAppTest.readDisk('/notes/welcome.md'))
  expect(stored).toBe(source)
})
