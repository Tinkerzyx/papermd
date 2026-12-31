import { expect, test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import type {} from './review-controls'

const RANGE_TEXT = '本轮测试中，第一组样本的合格率为42.5~61.8%。换用另一组样本后，在相同的测试条件下，第二组样本的合格率约为52~65%。'

test('keeps range prose at body size and exports real three-line table rules', async ({ page }, testInfo) => {
  await page.goto('/e2e/app-harness.html')
  await expect(page.locator('.cm-content')).toContainText('Welcome')
  await page.addScriptTag({ type: 'module', url: '/e2e/review-controls.ts' })
  await page.waitForFunction(() => !!window.__reviewControls)
  const source = `${RANGE_TEXT}\n\nH~2~O 与 x^2^。\n\nTable: Numbers {#tbl:a}\n| A | B |\n|---|---|\n| 10~20、30~40 | $S_1^s$ |\n| 2 | 3 |\n\nSee [@tbl:a].`
  await page.evaluate(doc => { window.__reviewControls.setDocument(doc); window.__reviewControls.select(doc.length) }, source)
  const range = page.locator('.omd-body-first').filter({ hasText: RANGE_TEXT })
  await expect(range).toContainText('42.5~61.8%')
  await expect(range).toContainText('52~65%')
  await expect(range.locator('.omd-sub, .omd-sup')).toHaveCount(0)
  await expect(page.locator('.omd-sub')).toHaveText('2')
  await expect(page.locator('.omd-sup')).toHaveText('2')
  await expect(page.locator('.omd-table td').first()).toContainText('10~20、30~40')
  await page.evaluate(() => window.__omdAppTest.runMenuCommand('export-docx'))
  await expect.poll(() => page.evaluate(() => ({ written: !!window.__omdAppTest.wordExport(), errors: window.__omdAppTest.errors() }))).toEqual({ written: true, errors: [] })
  const output = await page.evaluate(() => window.__omdAppTest.wordExport())
  const file = testInfo.outputPath('word-ranges-three-line.docx')
  writeFileSync(file, Buffer.from(output!.docxBase64, 'base64'))
  await testInfo.attach('Native Word export', { path: file })
  expect(await page.evaluate(() => window.__reviewControls.text())).toBe(source)
  await page.screenshot({ path: testInfo.outputPath('range-prose.png') })
})
