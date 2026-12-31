import { expect, test } from "@playwright/test"

test('equation references preview without navigation and dismiss on leave', async ({ page }) => {
  const source = 'See [-@eq:far].\n\n| Ref |\n|---|\n| [-@eq:far] |\n\n' + 'ordinary paragraph\n\n'.repeat(2200) + '$$\nx^2+y^2=z^2\\tag{5.5}\\label{eq:far}\n$$'
  await page.goto('/e2e/harness.html?doc=Tail')
  await page.evaluate(doc => window.__view.dispatch({ changes: { from: 0, to: window.__view.state.doc.length, insert: doc }, selection: { anchor: 0 } }), source)
  const refs = page.locator('[data-equation-ref]')
  await expect(refs.first()).toHaveText('(5.5)')
  const head = await page.evaluate(() => window.__view.state.selection.main.head)
  await refs.first().hover()
  const bubble = page.getByRole('tooltip')
  await expect(bubble.locator('.omd-equation-preview-formula mjx-container > svg')).toHaveCount(1)
  await expect(bubble).toHaveCSS('opacity', '1')
  await expect(bubble).toHaveCSS('background-color', 'rgb(247, 247, 247)')
  await expect(bubble.locator('mjx-container').first()).toHaveCSS('color', 'rgb(0, 0, 0)')
  const box = (await bubble.boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.y).toBeGreaterThanOrEqual(0)
  expect(await page.evaluate(() => window.__view.state.selection.main.head)).toBe(head)
  await page.screenshot({ path: test.info().outputPath('papermd-equation-preview.png') })
  await page.mouse.move(1000, 600)
  await expect(bubble).toHaveCount(0)
  await refs.nth(1).hover()
  await expect(page.getByRole('tooltip').locator('.omd-equation-preview-formula mjx-container > svg')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('tooltip')).toHaveCount(0)
  await refs.first().hover()
  await expect(page.getByRole('tooltip')).toHaveCSS('opacity', '1')
  await refs.first().click()
  expect(await page.evaluate(() => window.__view.state.selection.main.head)).toBeGreaterThan(20000)
  await expect(page.getByRole('tooltip')).toHaveCount(0)
  expect(await page.evaluate(() => window.__harnessErrors)).toEqual([])
})


test('wide equations fit the window without scrolling while short previews stay compact', async ({ page }) => {
  await page.setViewportSize({ width: 720, height: 600 })
  const long = Array.from({ length: 45 }, (_, i) => `a_{${i}}`).join('+')
  const source = `See [-@eq:short] and [-@eq:long].\n\n$$\nx+y\\label{eq:short}\n$$\n\n$$\n${long}\\label{eq:long}\n$$`
  await page.goto(`/e2e/harness.html?doc=${encodeURIComponent(source)}`)
  const refs = page.locator('[data-equation-ref]')
  await expect(refs.first()).toHaveText('(1)')
  await refs.first().hover()
  const bubble = page.getByRole('tooltip')
  await expect(bubble).toHaveCSS('opacity', '1')
  expect((await bubble.boundingBox())!.width).toBeLessThan(400)
  const spacing = await bubble.evaluate(el => {
    const box = el.getBoundingClientRect()
    const formula = el.querySelector('.omd-equation-preview-formula')!.getBoundingClientRect()
    const number = el.querySelector('.omd-equation-preview-number')!.getBoundingClientRect()
    return { left: formula.left - box.left, right: box.right - number.right, gap: number.left - formula.right,
      font: getComputedStyle(el.querySelector('.omd-equation-preview-content')!).fontSize }
  })
  expect(spacing.left).toBeCloseTo(18, 0)
  expect(spacing.right).toBeCloseTo(18, 0)
  expect(spacing.gap).toBeCloseTo(24, 0)
  expect(spacing.font).toBe('14.4px')
  await refs.nth(1).hover()
  await expect(bubble).toHaveCSS('opacity', '1')
  const geometry = await bubble.evaluate(el => {
    const content = el.querySelector('.omd-equation-preview-content')!
    const svg = el.querySelector('.omd-equation-preview-formula mjx-container > svg')!
    const rect = el.getBoundingClientRect(), formula = svg.getBoundingClientRect()
    return { width: rect.width, left: rect.left, right: rect.right, formulaLeft: formula.left, formulaRight: formula.right,
      client: content.clientWidth, scroll: content.scrollWidth }
  })
  expect(geometry.width).toBeCloseTo(696, 0)
  expect(geometry.left).toBeGreaterThanOrEqual(12)
  expect(geometry.right).toBeLessThanOrEqual(708)
  expect(geometry.scroll).toBeLessThanOrEqual(geometry.client + 1)
  expect(geometry.formulaLeft).toBeGreaterThanOrEqual(geometry.left)
  expect(geometry.formulaRight).toBeLessThanOrEqual(geometry.right)
  await page.screenshot({ path: test.info().outputPath('papermd-equation-preview-wide.png') })
})
