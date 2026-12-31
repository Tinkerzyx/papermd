import { expect, test } from '@playwright/test'

test('keeps legacy geometry, applies every body alignment and point spacing, and preserves source', async ({ page }) => {
  await page.goto('/e2e/app-harness.html')
  await expect(page.locator('.cm-content')).toContainText('Welcome')
  await page.addScriptTag({ type: 'module', url: '/e2e/review-controls.ts' })
  await page.waitForFunction(() => !!window.__reviewControls)
  const source = '# Heading\n\n' + '正文 text '.repeat(90) + '\n\nTail'
  await page.evaluate(doc => window.__reviewControls.setDocument(doc), source)
  const body = page.locator('.omd-body-first').first()
  const previousHeight = await body.evaluate(el => el.getBoundingClientRect().height)
  await page.evaluate(() => window.__omdAppTest.runMenuCommand('preferences'))
  await page.getByRole('tab', { name: 'Typography', exact: true }).click()
  await expect(page.getByLabel('Line Height', { exact: true })).toHaveValue('multiple')
  for (const alignment of ['left', 'center', 'right', 'justify', 'distribute']) {
    await page.getByLabel('Alignment', { exact: true }).selectOption(alignment)
    await expect(body).toHaveCSS('text-align', alignment === 'distribute' ? 'justify' : alignment)
  }
  await page.getByLabel('Alignment', { exact: true }).selectOption('left')
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  expect(await body.evaluate(el => el.getBoundingClientRect().height)).toBeCloseTo(previousHeight, 0)
  await page.evaluate(() => window.__omdAppTest.runMenuCommand('preferences'))
  await page.getByRole('tab', { name: 'Typography', exact: true }).click()
  for (const kind of ['single', 'oneAndHalf', 'double', 'atLeast', 'exact', 'multiple']) {
    await page.getByLabel('Line Height', { exact: true }).selectOption(kind)
    if (kind === 'exact' || kind === 'atLeast') await page.getByLabel('At', { exact: true }).fill('24')
    if (kind === 'exact') await expect(body).toHaveCSS('line-height', '32px')
  }
  await page.getByLabel('Line Height', { exact: true }).selectOption('oneAndHalf')
  const presetHeight = await body.evaluate(el => el.getBoundingClientRect().height)
  await page.getByLabel('Line Height', { exact: true }).selectOption('multiple')
  await page.getByLabel('At', { exact: true }).fill('1.5')
  expect(await body.evaluate(el => el.getBoundingClientRect().height)).toBeCloseTo(presetHeight, 0)
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  expect(await page.evaluate(() => window.__reviewControls.text())).toBe(source)
  expect(await page.evaluate(() => window.__omdAppTest.errors())).toEqual([])
})

test('minimum spacing admits tall inline math while exact spacing fixes the text line box', async ({ page }) => {
  await page.goto('/e2e/app-harness.html')
  await expect(page.locator('.cm-content')).toContainText('Welcome')
  await page.addScriptTag({ type: 'module', url: '/e2e/review-controls.ts' })
  await page.waitForFunction(() => !!window.__reviewControls)
  await page.evaluate(() => { const doc = 'Text $\\frac{\\frac{a}{b}}{c}$ tail.\nNext'; window.__reviewControls.setDocument(doc); window.__reviewControls.select(doc.length) })
  await expect(page.locator('.omd-inline-math mjx-container')).toBeVisible()
  await page.evaluate(() => window.__omdAppTest.runMenuCommand('preferences'))
  await page.getByRole('tab', { name: 'Typography', exact: true }).click()
  await page.getByLabel('Line Height', { exact: true }).selectOption('atLeast')
  await page.getByLabel('At', { exact: true }).fill('12')
  const row = page.locator('.omd-body-first').first()
  expect(await row.evaluate(el => el.getBoundingClientRect().height)).toBeGreaterThan(16)
  await page.getByLabel('Line Height', { exact: true }).selectOption('exact')
  await page.getByLabel('At', { exact: true }).fill('12')
  expect(await row.evaluate(el => el.getBoundingClientRect().height)).toBeCloseTo(16, 0)
  await expect(page.locator('.omd-inline-math mjx-container')).toBeVisible()
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await page.evaluate(() => { const source = window.__reviewControls.text(); window.__reviewControls.select(source.indexOf('$ tail') + 1) })
  await expect(page.locator('.cm-cursor').first()).toHaveCSS('height', /(?:[1-9][0-9]*|[0-9]*\.[0-9]+)px/)
})

test('scales body presets from the selected fonts natural line height', async ({ page }) => {
  await page.goto('/e2e/app-harness.html')
  await expect(page.locator('.cm-content')).toContainText('Welcome')
  await page.addScriptTag({ type: 'module', url: '/e2e/review-controls.ts' })
  await page.waitForFunction(() => !!window.__reviewControls)
  await page.evaluate(() => window.__reviewControls.setDocument('正文中文 Ag012 '.repeat(100)))
  await page.evaluate(() => window.__omdAppTest.runMenuCommand('preferences'))
  await page.getByRole('tab', { name: 'Typography', exact: true }).click()
  await page.getByLabel('Chinese Font', { exact: false }).click()
  await page.getByRole('option', { name: 'FangSong', exact: true }).click()
  await page.getByLabel('Western Font', { exact: false }).click()
  await page.getByRole('option', { name: 'Times New Roman', exact: true }).click()
  for (const [kind, factor] of [['single', 1], ['oneAndHalf', 1.5], ['double', 2]] as const) {
    await page.getByLabel('Line Height', { exact: true }).selectOption(kind)
    await page.evaluate(() => document.fonts.ready)
    await expect.poll(async () => page.locator('.omd-body-first').first().evaluate((line, multiple) => {
      const style = getComputedStyle(line)
      const probe = document.createElement('div')
      probe.style.cssText = `position:absolute;visibility:hidden;white-space:pre;line-height:normal;font-family:${style.fontFamily};font-size:${style.fontSize}`
      probe.textContent = '国Ag012\n国Ag012'
      document.body.appendChild(probe)
      const natural = probe.getBoundingClientRect().height / 2
      probe.remove()
      return Math.abs(parseFloat(style.lineHeight) - natural * multiple)
    }, factor)).toBeLessThan(0.2)
  }
  await page.getByRole('button', { name: 'Done', exact: true }).click()
})

test('aligns multirow selection to body rows rather than the inherited editor pitch', async ({ page }) => {
  await page.goto('/e2e/app-harness.html')
  await expect(page.locator('.cm-content')).toContainText('Welcome')
  await page.addScriptTag({ type: 'module', url: '/e2e/review-controls.ts' })
  await page.waitForFunction(() => !!window.__reviewControls)
  await page.evaluate(() => window.__reviewControls.setDocument('正文中文 Ag012 '.repeat(100)))
  await page.evaluate(() => window.__omdAppTest.runMenuCommand('preferences'))
  await page.getByRole('tab', { name: 'Typography', exact: true }).click()
  await page.getByLabel('Line Height', { exact: true }).selectOption('double')
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await page.evaluate(() => window.__reviewControls.select(0, 200))
  await expect.poll(() => page.locator('.cm-selectionBackground').count()).toBeGreaterThan(1)
  const geometry = await page.locator('.omd-body-first').first().evaluate(line => {
    const top = line.getBoundingClientRect().top
    const pitch = parseFloat(getComputedStyle(line).lineHeight)
    const edges = [...document.querySelectorAll('.cm-selectionBackground')].flatMap(element => {
      const rect = element.getBoundingClientRect()
      return [rect.top, rect.bottom].map(y => (y - top) / pitch)
    })
    return { edges, pitch }
  })
  for (const edge of geometry.edges) expect(Math.abs(edge - Math.round(edge)) * geometry.pitch).toBeLessThan(1)
})

test('applies the common CJK rule and Latin font metrics at all three presets', async ({ page }) => {
  await page.goto('/e2e/app-harness.html?wordMetrics=1')
  await expect(page.locator('.cm-content')).toContainText('Welcome')
  await page.addScriptTag({ type: 'module', url: '/e2e/review-controls.ts' })
  await page.waitForFunction(() => !!window.__reviewControls)
  await page.evaluate(() => window.__reviewControls.setDocument('正文仿宋 Ag Typography '.repeat(50)))
  await page.evaluate(() => window.__omdAppTest.runMenuCommand('preferences'))
  await page.getByRole('tab', { name: 'Typography', exact: true }).click()
  await page.getByLabel('Font Size', { exact: true }).fill('12')
  for (const [font, expected] of [['FangSong', [15.54, 23.34, 31.08]], ['SimSun', [15.54, 23.34, 31.08]], ['SimHei', [15.54, 23.34, 31.08]], ['Microsoft YaHei', [20.58, 30.9, 41.16]], ['DengXian', [16.32, 24.36, 32.46]], ['Times New Roman', [13.86, 20.7, 27.6]]] as const) {
    await page.evaluate(fontName => window.__reviewControls.setDocument(fontName === 'FangSong' ? '国'.repeat(400) : 'Ag '.repeat(200)), font)
    for (const label of ['Chinese Font', 'Western Font']) {
      await page.getByLabel(label, { exact: false }).click()
      await page.getByRole('option', { name: font, exact: true }).click()
    }
    for (const [index, kind] of ['single', 'oneAndHalf', 'double'].entries()) {
      await page.getByLabel('Line Height', { exact: true }).selectOption(kind)
      await expect(page.locator('html')).toHaveAttribute('data-body-line-metrics', 'word')
      await expect.poll(async () => page.locator('.omd-body-first').first().evaluate((line, target) =>
        Math.abs(parseFloat(getComputedStyle(line).lineHeight) * 0.75 - target), expected[index])).toBeLessThan(0.25)
      const advance = await page.locator('.omd-body-first').first().evaluate(line => {
        const node = document.createTreeWalker(line, NodeFilter.SHOW_TEXT).nextNode()
        if (!node) throw new Error('Missing body text')
        let first: number | undefined
        for (let offset = 0; offset < (node.textContent?.length ?? 0); offset++) {
          const range = document.createRange()
          range.setStart(node, offset); range.setEnd(node, offset + 1)
          const rect = range.getBoundingClientRect()
          if (first === undefined) first = rect.top
          else if (rect.top > first + 1) return (rect.top - first) * 0.75
        }
        throw new Error('Expected at least two wrapped text rows')
      })
      expect(Math.abs(advance - expected[index])).toBeLessThan(0.25)
    }
  }
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await page.evaluate(() => window.__reviewControls.select(0, 150))
  await expect.poll(() => page.locator('.cm-selectionBackground').count()).toBeGreaterThan(1)
  expect(await page.evaluate(() => window.__omdAppTest.errors())).toEqual([])
})
