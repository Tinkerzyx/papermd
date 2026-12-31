import { expect, test } from "@playwright/test"
import type {} from "./review-controls"
const table = '| A | B |\n|---|---|\n| 1 | 2 |'
test('table captions, references, numbering and source preservation', async ({ page }) => {
  const source = `Start. See [-@tbl:first] and [@tbl-second].\n\nTable: **Rates** {#tbl:first}\n\n${table}\n\n${table}\n\n: Results {#tbl-second}\n\nTail`
  await page.goto('/e2e/harness.html?doc=Tail')
  await page.evaluate(doc => window.__view.dispatch({ changes: { from: 0, to: window.__view.state.doc.length, insert: doc }, selection: { anchor: 0 } }), source)
  await expect(page.locator('.omd-table-caption')).toHaveCount(2)
  await expect(page.locator('.omd-table-caption').first()).toHaveText('Table 1. Rates')
  await expect(page.locator('[data-table-ref]')).toHaveText(['1', 'Table 2'])
  await expect(page.locator('.omd-table-caption').first()).toHaveCSS('text-indent', '0px')
  expect(await page.evaluate(() => window.__view.state.doc.toString())).toBe(source)
  await page.evaluate(insert => window.__view.dispatch({ changes: { from: 0, insert } }), `${table}\n\n`)
  await expect(page.locator('[data-table-ref]')).toHaveText(['2', 'Table 3'])
  await page.locator('[data-table-ref]').first().click()
  expect(await page.evaluate(() => window.__view.state.selection.main.head)).toBeGreaterThan(50)
  expect(await page.evaluate(() => window.__harnessErrors)).toEqual([])
})

test('table directory discovers unlabeled tables and navigates', async ({ page }) => {
  await page.goto('/e2e/app-harness.html')
  const editor = page.locator('.editor-host:not([hidden]) .cm-content')
  await expect(editor).toContainText('Welcome')
  await page.addScriptTag({ type: 'module', url: '/e2e/review-controls.ts' })
  await page.waitForFunction(() => !!window.__reviewControls)
  await page.evaluate(doc => { window.__reviewControls.setDocument(doc); window.__reviewControls.select(doc.length) }, `Start\n\nTable: Rates {#tbl:rates}\n\n${table}\n\n${table}\n\nTail`)
  await page.evaluate(() => window.__omdAppTest.runMenuCommand('preferences'))
  await page.getByRole('tab', { name: 'Typography', exact: true }).click()
  await page.getByRole('radio', { name: '2 characters', exact: true }).click()
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await expect(editor.locator('.omd-table-caption')).toHaveCSS('text-indent', '0px')
  await expect(editor.locator('.omd-body-first').filter({ hasText: 'Start' })).toHaveCSS('text-indent', '32px')
  const toggle = page.locator('.outline-toggle-btn')
  if (await toggle.getAttribute('aria-expanded') === 'false') await toggle.click()
  const directory = page.getByRole('region', { name: 'Tables', exact: true })
  await expect(directory.getByRole('button')).toHaveCount(2)
  await expect(directory.getByRole('button').first()).toHaveText('Table 1 · Rates')
  await directory.getByRole('button').first().click()
  await expect(editor).toContainText('Table: Rates {#tbl:rates}')
})

test('offscreen table references resolve, update in cells and warn on duplicates', async ({ page }) => {
  const source = `Start. [-@tbl:last]\n\n| Link |\n|---|\n| [@tbl:last] |\n\n${'ordinary text\n\n'.repeat(2200)}Table: Distant {#tbl:last}\n\n${table}\n\nTail`
  await page.goto('/e2e/harness.html?doc=Tail')
  await page.evaluate(doc => window.__view.dispatch({ changes: { from: 0, to: window.__view.state.doc.length, insert: doc }, selection: { anchor: 0 }, scrollIntoView: true }), source)
  await expect(page.locator('[data-table-ref]')).toHaveText(['2', 'Table 2'])
  await page.evaluate(insert => window.__view.dispatch({ changes: { from: 0, insert } }), `Table: Duplicate {#tbl:last}\n\n${table}\n\n`)
  await expect(page.locator('[data-table-ref]').first()).toHaveText('??')
  await expect(page.locator('[data-table-ref]').first()).toHaveClass(/omd-equation-warning/)
  await page.evaluate(length => window.__view.dispatch({ changes: { from: 0, to: length, insert: '' } }), `Table: Duplicate {#tbl:last}\n\n${table}\n\n`.length)
  await expect(page.locator('[data-table-ref]')).toHaveText(['2', 'Table 2'])
  await page.locator('[data-table-ref]').first().click()
  expect(await page.evaluate(() => window.__view.state.selection.main.head)).toBeGreaterThan(20000)
  expect(await page.evaluate(() => window.__harnessErrors)).toEqual([])
})

test('document YAML produces chapter table numbers, Chinese prefixes and source-defined caption highlights', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 1100 })
  const source = `---\nchapters: true\nchaptersDepth: 1\nnumberSections: false\ntableTitle: 表\ntblPrefix: 表\ntableTemplate: '$$tableTitle$$$$i$$ $$t$$'\n---\n\n# 5 Chapter {#sec:chapter-five number=5}\n\nSee [@tbl:rates] and [-@tbl:rates].\n\nTable: ==Rates== {#tbl:rates}\n\n${table}\n\n## 5.1 Introduction\n\nTable: ==Results== {#tbl:results}\n\n${table}\n\nTail`
  await page.goto('/e2e/harness.html?doc=Tail')
  await page.evaluate(doc => window.__view.dispatch({ changes: { from: 0, to: window.__view.state.doc.length, insert: doc }, selection: { anchor: doc.length } }), source)
  await expect(page.locator('.omd-table-caption')).toHaveText(['表5.1 Rates', '表5.2 Results'])
  await expect(page.locator('[data-table-ref]')).toHaveText(['表5.1', '5.1'])
  await expect(page.locator('.omd-table-caption .omd-highlight').first()).toHaveCSS('background-color', 'rgba(255, 229, 100, 0.55)')
  await expect(page.locator('.omd-table-caption').first()).toHaveCSS('font-weight', '400')
  expect(await page.evaluate(() => window.__view.state.doc.toString())).toBe(source)
  await page.evaluate(() => {
    const view = window.__view
    const from = view.state.doc.toString().indexOf('number=5') + 'number='.length
    view.dispatch({ changes: { from, to: from + 1, insert: '6' } })
  })
  await expect(page.locator('[data-table-ref]')).toHaveText(['表6.1', '6.1'])
  await expect(page.locator('.omd-table-caption')).toHaveText(['表6.1 Rates', '表6.2 Results'])
  await page.evaluate(() => {
    const view = window.__view
    const from = view.state.doc.toString().indexOf('==Rates==')
    view.dispatch({ changes: { from, to: from + '==Rates=='.length, insert: 'Rates' } })
  })
  await expect(page.locator('.omd-table-caption').first().locator('.omd-highlight')).toHaveCount(0)
  await expect(page.locator('.omd-table-caption').nth(1).locator('.omd-highlight')).toHaveCSS('background-color', 'rgba(255, 229, 100, 0.55)')
  expect(await page.evaluate(() => window.__view.state.doc.toString())).toBe(source.replace('number=5', 'number=6').replace('==Rates==', 'Rates'))
  expect(await page.evaluate(() => window.__harnessErrors)).toEqual([])
})
