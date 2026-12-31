import { expect, test, type Page } from "@playwright/test"
import type {} from "./review-controls"

const width = 1200
const height = 840

// The app harness has no Tauri host. Give it the logical viewport that a
// native page zoom produces, without scaling any CSS dimensions or font sizes.
async function start(page: Page, source?: string) {
  await page.setViewportSize({ width, height })
  await page.exposeFunction("__omdSetInterfaceZoom", (percent: number) =>
    page.setViewportSize({ width: Math.round(width * 100 / percent), height: Math.round(height * 100 / percent) }))
  await page.goto("/e2e/app-harness.html?exportTypography&wordMetrics=1&savedFonts&paged")
  await expect(page.locator(".cm-content")).toContainText("Welcome")
  await page.addScriptTag({ type: "module", url: "/e2e/review-controls.ts" })
  await page.waitForFunction(() => !!window.__reviewControls)
  if (source) await page.evaluate(doc => window.__reviewControls.setDocument(doc), source)
}

async function settled(page: Page, percent: number) {
  await expect(page.locator("#statusbar-zoom")).toHaveValue(String(percent))
  await page.waitForFunction(value => innerWidth === value, Math.round(width * 100 / percent))
  await page.evaluate(async () => {
    for (let i = 0; i < 12; i++) await new Promise(requestAnimationFrame)
  })
}

test("zoom works in the editor and settings, survives reload and never changes typography", async ({ page }) => {
  await start(page)
  const original = await page.evaluate(() => window.__omdAppTest.settings())
  await page.locator(".cm-content").first().focus()
  await page.keyboard.press("Meta+=")
  await settled(page, 110)
  await page.keyboard.press("Control+-")
  await settled(page, 100)
  await page.evaluate(() => window.__omdAppTest.runMenuCommand("preferences"))
  const setting = page.locator("#setting-interface-zoom")
  await setting.selectOption("125")
  await settled(page, 125)
  await page.evaluate(() => window.__omdAppTest.runMenuCommand("zoom-in"))
  await expect(setting).toHaveValue("135")
  await settled(page, 135)
  await page.keyboard.press("Meta+0")
  await settled(page, 100)
  await page.keyboard.press("Escape")
  await page.locator("#statusbar-zoom").selectOption("200")
  await settled(page, 200)
  await expect(page.locator("#statusbar-zoom")).toBeInViewport({ ratio: 1 })
  expect(await page.evaluate(() => window.__omdAppTest.settings())).toEqual(original)
  await page.reload()
  await settled(page, 200)
  await page.keyboard.press("Meta+0")
  await settled(page, 100)
  expect(await page.evaluate(() => window.__omdAppTest.errors())).toEqual([])
})

test("reflow retains the visible wrapped text without moving the caret or editing the document", async ({ page }) => {
  const doc = Array.from({ length: 140 }, (_, i) =>
    String(i) + " 正文排版，缩放期间要保持阅读位置。Example text. ".repeat(18)).join("\n\n")
  await start(page, doc)
  await page.evaluate(() => {
    const editor = window.__reviewControls.view()
    editor.scrollDOM.scrollTop = editor.scrollDOM.scrollHeight / 2
  })
  await settled(page, 100)
  for (const percent of [125, 150, 90, 100]) {
    const before = await page.evaluate(() => {
      const editor = window.__reviewControls.view()
      const box = editor.scrollDOM.getBoundingClientRect()
      const content = editor.contentDOM.getBoundingClientRect()
      const pos = editor.posAtCoords({ x: content.left + Math.min(content.width, box.width) / 3, y: box.top + 16 }, false)
      return { pos, offset: editor.coordsAtPos(pos, 1)!.top - box.top }
    })
    await page.locator("#statusbar-zoom").selectOption(String(percent))
    await settled(page, percent)
    const after = await page.evaluate(({ pos }) => {
      const editor = window.__reviewControls.view()
      return editor.coordsAtPos(pos, 1)!.top - editor.scrollDOM.getBoundingClientRect().top
    }, before)
    expect(Math.abs(after - before.offset), "drift at " + percent).toBeLessThan(3)
  }
  expect(await page.evaluate(() => window.__reviewControls.head())).toBe(0)
  expect(await page.evaluate(() => window.__reviewControls.text())).toBe(doc)
  expect(await page.evaluate(() => window.__omdAppTest.errors())).toEqual([])
})

test("new and existing editor windows follow the same scale in Source mode", async ({ page }) => {
  await start(page, "# Source\n\nText")
  await page.evaluate(() => window.__omdAppTest.runMenuCommand("view-source"))
  await expect(page.locator(".cm-content")).toContainText("# Source")
  await page.keyboard.press("Meta+=")
  await settled(page, 110)
  const sibling = await page.context().newPage()
  await start(sibling)
  await settled(sibling, 110)
  await sibling.locator("#statusbar-zoom").selectOption("90")
  await settled(sibling, 90)
  await sibling.close()
  await settled(page, 90)
  await expect(page.locator(".cm-content")).toContainText("# Source")
  expect(await page.evaluate(() => window.__reviewControls.text())).toBe("# Source\n\nText")
})

test("scroll input immediately takes priority over zoom compensation", async ({ page }) => {
  await start(page, "Example sentence. ".repeat(40).concat("\n\n").repeat(80))
  const delta = await page.evaluate(async () => {
    const scroller = window.__reviewControls.view().scrollDOM
    scroller.scrollTop = scroller.scrollHeight / 2
    await new Promise(requestAnimationFrame)
    window.__omdAppTest.runMenuCommand("zoom-in")
    for (let i = 0; i < 30 && innerWidth === 1200; i++) await new Promise(requestAnimationFrame)
    if (innerWidth === 1200) throw new Error("No zoom reflow")
    await new Promise(requestAnimationFrame)
    scroller.dispatchEvent(new WheelEvent("wheel", { bubbles: true, deltaY: 400 }))
    const at = scroller.scrollTop
    scroller.scrollTop = at + 400
    for (let i = 0; i < 10; i++) await new Promise(requestAnimationFrame)
    return scroller.scrollTop - at
  })
  expect(delta).toBeGreaterThan(300)
})

test("zoom leaves paged HTML and native PDF/PNG export inputs unchanged", async ({ page }) => {
  const source = "# Heading\n\n文字 Example\n\n下一段 Second paragraph"
  await start(page, source)
  async function capture() {
    await page.evaluate(() => window.__omdAppTest.runMenuCommand("export-html"))
    await page.waitForFunction(() => window.__omdAppTest.htmlExport() !== null)
    const html = await page.evaluate(() => window.__omdAppTest.htmlExport())
    async function native(command: string, format: string) {
      await page.evaluate(id => window.__omdAppTest.runMenuCommand(id), command)
      await page.waitForFunction(f => window.__omdAppTest.nativeExport()?.format === f, format)
      return page.evaluate(() => window.__omdAppTest.nativeExport())
    }
    return { html, pdf: await native("export-pdf", "pdf"), png: await native("export-image", "png") }
  }
  const original = await capture()
  await page.locator("#statusbar-zoom").selectOption("150")
  await settled(page, 150)
  // Reload for a clean set of export targets and repeat with persisted zoom.
  await page.reload()
  await expect(page.locator(".cm-content")).toContainText("Welcome")
  await page.addScriptTag({ type: "module", url: "/e2e/review-controls.ts" })
  await page.waitForFunction(() => !!window.__reviewControls)
  await page.evaluate(doc => window.__reviewControls.setDocument(doc), source)
  await settled(page, 150)
  expect(await capture()).toEqual(original)
  expect(await page.evaluate(() => window.__omdAppTest.errors())).toEqual([])
})
