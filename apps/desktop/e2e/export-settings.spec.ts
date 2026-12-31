import { writeFileSync } from "node:fs"
import AxeBuilder from "@axe-core/playwright"
import { expect, test, type Page } from "@playwright/test"
import type {} from "./review-controls"

async function openExport(page: Page) {
  await page.route("**/e2e/app-harness.html", async route => {
    const response = await route.fetch()
    await route.fulfill({ response, headers: { ...response.headers(),
      "Content-Security-Policy": "frame-src 'self'; frame-ancestors 'none'; img-src 'self' data: https:; object-src 'none'; base-uri 'none'",
    } })
  })
  await page.goto("/e2e/app-harness.html")
  await expect(page.locator(".cm-content")).toContainText("Welcome")
  await page.addScriptTag({ type: "module", url: "/e2e/review-controls.ts" })
  await page.waitForFunction(() => !!window.__reviewControls)
  await page.evaluate(() => window.__omdAppTest.runMenuCommand("preferences"))
  await page.getByRole("tab", { name: "Export", exact: true }).click()
  return page.getByRole("tablist", { name: "Export formats" })
}

async function exportHtml(page: Page, source: string) {
  await page.getByRole("button", { name: "Done", exact: true }).click()
  await page.evaluate(text => {
    window.__reviewControls.setDocument(text)
    window.__omdAppTest.runMenuCommand("export-html")
  }, source)
  await page.waitForFunction(() => window.__omdAppTest.htmlExport() || window.__omdAppTest.errors().length)
  expect(await page.evaluate(() => window.__omdAppTest.errors())).toEqual([])
  expect(await page.evaluate(() => window.__reviewControls.text())).toBe(source)
  await expect(page.locator("iframe[sandbox]")).toHaveCount(0)
  const html = await page.evaluate(() => window.__omdAppTest.htmlExport()!)
  expect(html).not.toContain("<script")
  expect(html).toContain("script-src 'none'")
  const output = await page.context().newPage()
  await output.setContent(html)
  return { output, html }
}

test("uses five keyboard-accessible tabs and keeps format controls separate", async ({ page }, info) => {
  const tabs = await openExport(page)
  await expect(tabs.getByRole("tab")).toHaveText(["General", "Image", "PDF", "HTML", "Word"])
  const general = tabs.getByRole("tab", { name: "General" })
  await expect(general).toHaveAttribute("aria-selected", "true")
  await page.getByLabel("Top margin").fill("12.5")
  await page.getByRole("radio", { name: "Landscape" }).click()
  await page.getByLabel("Heading page breaks").selectOption("h1")
  await page.getByLabel("Header and page number").check()
  await page.screenshot({ path: info.outputPath("general.png") })
  await general.press("ArrowRight")
  await page.getByLabel("Export Width").selectOption("1200")
  await page.getByRole("radio", { name: "3x" }).click()
  await expect(page.getByText("Resulting image width: 3600 px")).toBeVisible()
  for (const name of ["PDF", "Word"]) {
    await tabs.getByRole("tab", { name }).click()
    await expect(page.getByRole("tabpanel", { name, exact: true })).toBeEmpty()
  }
  await tabs.getByRole("tab", { name: "Word" }).press("ArrowLeft")
  await expect(tabs.getByRole("tab", { name: "HTML" })).toBeFocused()
  await page.getByRole("radio", { name: "Continuous" }).press("ArrowLeft")
  await expect(page.getByRole("radio", { name: "Paged" })).toBeChecked()
  await page.screenshot({ path: info.outputPath("html.png") })
  expect((await new AxeBuilder({ page }).include(".settings-modal").analyze()).violations).toEqual([])
  await tabs.getByRole("tab", { name: "HTML" }).press("Home")
  await expect(page.getByLabel("Top margin")).toHaveValue("12.5")
  expect(await page.evaluate(() => window.__omdAppTest.settings())).toMatchObject({
    exportHtmlLayout: "paged", exportOrientation: "landscape", exportWidth: 1200, exportScale: 3,
  })
  await page.getByRole("button", { name: "Done", exact: true }).click()
  await page.evaluate(() => {
    window.__reviewControls.setDocument("# Introduction\n\nTest\n\n# Conclusions")
    window.__omdAppTest.runMenuCommand("export-docx")
  })
  await page.waitForFunction(() => window.__omdAppTest.wordExport() || window.__omdAppTest.errors().length)
  expect(await page.evaluate(() => window.__omdAppTest.errors())).toEqual([])
  const docx = await page.evaluate(() => window.__omdAppTest.wordExport()!)
  writeFileSync(info.outputPath("shared-page.docx"), Buffer.from(docx.docxBase64, "base64"))
})

test("continuous HTML ignores shared paper, title breaks and headers", async ({ page }) => {
  const tabs = await openExport(page)
  await page.getByLabel("Paper", { exact: true }).selectOption("letter")
  await page.getByLabel("Heading page breaks").selectOption("h1")
  await page.getByLabel("Header and page number").check()
  await tabs.getByRole("tab", { name: "HTML" }).click()
  await expect(page.getByRole("radio", { name: "Continuous" })).toBeChecked()
  const { output, html } = await exportHtml(page, "# First\n\nText\n\n# Second")
  expect(html).not.toContain("@page{")
  await expect(output.locator("header,footer,.omd-sheet")).toHaveCount(0)
  await expect(output.locator("body > h1")).toHaveText(["First", "Second"])
  await expect(output).toHaveTitle("welcome")
})

test("paged HTML lays out real sheets with landscape paper, margins and running heads", async ({ page, browserName }, info) => {
  const tabs = await openExport(page)
  await page.getByLabel("Paper", { exact: true }).selectOption("letter")
  await page.getByRole("radio", { name: "Landscape" }).click()
  await page.getByLabel("Top margin").fill("12.7")
  await page.getByLabel("Left margin").fill("25.4")
  await page.getByLabel("Heading page breaks").selectOption("h1-h2")
  await page.getByLabel("Header and page number").check()
  await tabs.getByRole("tab", { name: "HTML" }).click()
  await page.getByRole("radio", { name: "Paged" }).click()
  const { output, html } = await exportHtml(page, [
    "# One", "First paragraph", "## Two", "### Subheading", "Some $x^2$ text.",
    '<div class="page-break"></div>', "# Three", "End", '<div class="page-break"></div>',
  ].join("\n\n"))
  expect(html).toContain("@page{size:279.4mm 215.9mm;")
  const sheets = output.locator(".omd-sheet")
  await expect(sheets).toHaveCount(3)
  await expect(sheets.locator("header")).toHaveText(["welcome", "welcome", "welcome"])
  await expect(sheets.locator("footer")).toHaveText(["1", "2", "3"])
  await expect(sheets.nth(1).locator("h2,h3")).toHaveText(["Two", "Subheading"])
  await expect(sheets.nth(1).locator("mjx-container svg").first()).toBeVisible()
  for (const sheet of await sheets.all()) {
    const rect = (await sheet.boundingBox())!
    expect(Math.abs(rect.width - 1056)).toBeLessThan(1)
    expect(Math.abs(rect.height - 816)).toBeLessThan(1)
    const content = (await sheet.locator(".omd-page-content").boundingBox())!
    expect(Math.abs(content.x - rect.x - 96)).toBeLessThan(1)
    expect(Math.abs(content.y - rect.y - 48)).toBeLessThan(1)
    expect(Math.abs(rect.width - content.width - 96 - 16 * 96 / 25.4)).toBeLessThan(1)
    expect(Math.abs(rect.height - content.height - 48 - 16 * 96 / 25.4)).toBeLessThan(1)
  }
  await output.screenshot({ path: info.outputPath("paged.png"), fullPage: true })
  if (browserName === "chromium") {
    const printed = await output.pdf({ path: info.outputPath("paged-print.pdf"), preferCSSPageSize: true })
    expect(printed.toString("latin1").match(/\/Type\s*\/Page\b/g)).toHaveLength(3)
  }
})

test("paged HTML splits long CJK text and tables without missing content or duplicating anchors", async ({ page }) => {
  const tabs = await openExport(page)
  await tabs.getByRole("tab", { name: "HTML" }).click()
  await page.getByRole("radio", { name: "Paged" }).click()
  const text = "这是一个连续的长段落用于验证分页时的内容保留。".repeat(210)
  const rows = Array.from({ length: 72 }, (_, i) => "Row-" + i)
  const { output } = await exportHtml(page, [
    "# Intro", "", "**" + text + "**", "", "Table: Caption {#tbl:dataset}",
    "| Value |", "| --- |", ...rows.map(v => "| " + v + " |"), "", "The end.",
  ].join("\n"))
  const sheets = output.locator(".omd-sheet")
  expect(await sheets.count()).toBeGreaterThan(4)
  await expect(output.locator("header,footer")).toHaveCount(0)
  expect((await output.locator("p strong").allTextContents()).join("")).toEqual(text)
  await expect(output.locator("tbody td")).toHaveText(rows)
  await expect(output.locator(".omd-indexed-table[id]")).toHaveCount(1)
  await expect(output.locator("figcaption")).toHaveCount(1)
  await expect(output.locator("p").last()).toHaveText("The end.")
  for (const sheet of await sheets.all()) {
    expect(Math.abs((await sheet.boundingBox())!.height - 1122.52)).toBeLessThan(1)
  }
})

test("shows Chinese export controls and preserves the layout on reopening", async ({ page }, info) => {
  await page.goto("/e2e/app-harness.html")
  await expect(page.locator(".cm-content")).toContainText("Welcome")
  await page.evaluate(() => window.__omdAppTest.runMenuCommand("preferences"))
  await page.getByLabel("Language", { exact: true }).selectOption("zh")
  await page.getByRole("tab", { name: "导出", exact: true }).click()
  const tabs = page.getByRole("tablist", { name: "导出格式" })
  await expect(tabs.getByRole("tab")).toHaveText(["通用", "图片", "PDF", "HTML", "Word"])
  await page.screenshot({ path: info.outputPath("general-zh.png") })
  await tabs.getByRole("tab", { name: "HTML" }).click()
  await page.getByRole("radio", { name: "单页" }).click()
  await expect(page.getByRole("radio", { name: "单页" })).toBeChecked()
  await page.screenshot({ path: info.outputPath("html-zh.png"), animations: "disabled" })
  await page.keyboard.press("Escape")
  await page.evaluate(() => window.__omdAppTest.runMenuCommand("preferences"))
  await page.getByRole("tab", { name: "导出", exact: true }).click()
  await tabs.getByRole("tab", { name: "HTML" }).click()
  await expect(page.getByRole("radio", { name: "单页" })).toBeChecked()
  await expect(page.getByRole("radio", { name: "连续" })).not.toBeChecked()
})

test("preserves manual breaks, list numbering, inline links and local images in paged HTML", async ({ page }) => {
  const tabs = await openExport(page)
  await tabs.getByRole("tab", { name: "HTML" }).click()
  await page.getByRole("radio", { name: "Paged" }).click()
  const image = await page.evaluate(() => {
    const canvas = document.createElement("canvas")
    canvas.width = 200
    canvas.height = 180
    return canvas.toDataURL()
  })
  const items = Array.from({ length: 105 }, (_, i) => (i + 4) + ". Entry " + i)
  const { output } = await exportHtml(page, [
    "# Heading", "", "[Top](#heading)", "", '<div class="page-break"></div>', "",
    "![Plot](" + image + "){#fig:plot}", "", "See [-@fig:plot].", "", ...items,
    "", "<script>window.untrusted = 1</script>",
  ].join("\n"))
  await expect(output.locator(".omd-sheet").first().locator('a[href="#heading"]')).toHaveText("Top")
  await expect(output.locator(".omd-sheet").nth(1).locator("img")).toBeVisible()
  await expect(output.locator("figure[id]")).toHaveCount(1)
  expect(await output.locator("a.omd-equation-ref").getAttribute("href")).toBe("#" + await output.locator("figure").getAttribute("id"))
  await expect(output.locator("li")).toHaveCount(items.length)
  const ranges = await output.locator("ol").evaluateAll(lists => lists.map(list => ({
    start: Number(list.getAttribute("start")), count: list.children.length,
  })))
  expect(ranges.length).toBeGreaterThan(1)
  let next = 4
  for (const range of ranges) {
    expect(range.start).toBe(next)
    next += range.count
  }
  await expect(output.locator("script")).toHaveCount(0)
  await expect(output.locator("body")).toContainText("<script>window.untrusted = 1</script>")
})
