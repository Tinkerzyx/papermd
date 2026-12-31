import { expect, test, type Locator, type Page } from "@playwright/test"
import type {} from "./review-controls"

function sample(image: string) {
  return [
    "# 第一章 Heading", "第一段 English\n第二段 Text\n$x^2$", "$$\ny=x^2\n$$",
    "Table: 表题 Title {#tbl:sample}", "| A | B |\n|---|---:|\n| 中文 Text | 1 |",
    `![图题 Figure](${image}){#fig:sample}`, "# 第二章 Second", "End",
  ].join("\n\n")
}

async function start(page: Page, paged: boolean, source?: string, metrics = true) {
  await page.goto("/e2e/app-harness.html?exportTypography&savedFonts" + (metrics ? "&wordMetrics=1" : "") + (paged ? "&paged" : ""))
  await expect(page.locator(".cm-content")).toContainText("Welcome")
  await page.addScriptTag({ type: "module", url: "/e2e/review-controls.ts" })
  await page.waitForFunction(() => !!window.__reviewControls)
  const text = source ?? sample(await page.evaluate(() => {
    const canvas = document.createElement("canvas")
    canvas.width = 160
    canvas.height = 65
    const context = canvas.getContext("2d")!
    context.fillStyle = "#4a779d"
    context.fillRect(0, 0, 160, 65)
    return canvas.toDataURL()
  }))
  await page.evaluate(doc => {
    window.__reviewControls.setDocument(doc)
    window.__reviewControls.select(doc.length)
  }, text)
  await expect(page.locator("html")).toHaveAttribute("data-body-line-metrics", metrics ? "word" : "browser")
  return text
}

async function styles(locator: Locator) {
  return locator.first().evaluate(el => {
    const s = getComputedStyle(el)
    return { last: s.textAlignLast, family: s.fontFamily, size: s.fontSize, line: s.lineHeight, align: s.textAlign, indent: s.textIndent,
      top: s.paddingTop, bottom: s.paddingBottom }
  })
}

async function capture(page: Page, command: string) {
  await page.evaluate(id => window.__omdAppTest.runMenuCommand(id), command)
  await page.waitForFunction(() => window.__omdAppTest.htmlExport() || window.__omdAppTest.nativeExport() || window.__omdAppTest.errors().length)
  expect(await page.evaluate(() => window.__omdAppTest.errors())).toEqual([])
  const native = await page.evaluate(() => window.__omdAppTest.nativeExport())
  const html = native?.html ?? await page.evaluate(() => window.__omdAppTest.htmlExport()!)
  const output = await page.context().newPage()
  if (native?.format === "pdf") await output.emulateMedia({ media: "print" })
  if (native?.format === "png") await output.setViewportSize({ width: native.width, height: 720 })
  await output.setContent(html)
  await output.evaluate(() => document.fonts.ready.then(() => true))
  return { native, output, html }
}

for (const mode of ["continuous", "paged", "pdf", "image"]) {
  test(`${mode} shares live point typography and respects its paper policy`, async ({ page, browserName }, info) => {
    const source = await start(page, mode === "paged")
    const body = await styles(page.locator(".omd-body-first"))
    const heading = await styles(page.locator(".cm-line.omd-h1"))
    expect(body).toMatchObject({ size: "16px", line: "32px", align: "justify", top: "4px", bottom: "8px" })
    expect(parseFloat(heading.line)).toBeCloseTo(32 * 4 / 3, 1)
    const { native, output, html } = await capture(page, mode === "pdf" || mode === "image" ? "export-" + mode : "export-html")
    expect(await page.evaluate(() => window.__reviewControls.text())).toBe(source)
    expect(await styles(output.locator("h1"))).toEqual(heading)
    await expect(output.locator("p.omd-body")).toHaveText(["第一段 English", "第二段 Text", "End"])
    expect(await styles(output.locator("p.omd-body"))).toEqual(body)
    expect(await styles(output.locator(".omd-standalone-math"))).toMatchObject({ indent: "0px", top: "4px", bottom: "8px" })
    expect(await styles(output.locator(".omd-display-math"))).toMatchObject({ top: "4px", bottom: "8px" })
    await expect(output.locator("th").first()).toHaveCSS("text-align", "center")
    await expect(output.locator("th").last()).toHaveCSS("text-align", "right")
    const cell = await styles(output.locator("td"))
    expect(parseFloat(cell.line)).toBeCloseTo(26 * 4 / 3, 1)
    expect(cell.top).toBe("10px")
    await expect(output.locator("td").last()).toHaveCSS("text-align", "right")
    expect(await styles(output.locator(".omd-indexed-table figcaption"))).toMatchObject({ align: "right", top: "4px", bottom: "16px" })
    await expect(output.locator(".omd-indexed-figure img")).toHaveCSS("height", "65px")
    expect(await styles(output.locator(".omd-indexed-figure figcaption"))).toMatchObject({ size: "12px", top: "20px", bottom: "4px" })
    if (mode === "paged") {
      await expect(output.locator(".omd-sheet")).toHaveCount(2)
      await expect(output.locator("footer")).toHaveText(["1", "2"])
      expect(html).toContain("@page{size:279.4mm 215.9mm")
    } else if (mode === "pdf") {
      expect(native).toMatchObject({ format: "pdf", page: { paper: "letter", orientation: "landscape", marginTopMm: 12.7, headerFooter: true } })
      expect(html).toContain("@page{size:279.4mm 215.9mm")
      if (browserName === "chromium") await output.pdf({ path: info.outputPath("print.pdf"), preferCSSPageSize: true })
    } else {
      expect(html).not.toContain("@page{")
      await expect(output.locator(".omd-sheet,header,footer")).toHaveCount(0)
      if (mode === "image") expect(native).toMatchObject({ format: "png", width: 1200, scale: 3, page: { headerFooter: false } })
    }
    await output.screenshot({ path: info.outputPath("render.png"), fullPage: true })
  })
}

test("browser fallback and long paragraph continuations use the same layout", async ({ page }) => {
  const source = "正文测试".repeat(1200)
  await start(page, true, source, false)
  const { output } = await capture(page, "export-html")
  const paragraphs = output.locator(".omd-page-content p")
  expect((await paragraphs.allTextContents()).join("")).toBe(source)
  expect(await paragraphs.count()).toBeGreaterThan(2)
  expect((await styles(paragraphs)).line).toBe((await styles(page.locator(".omd-body-first"))).line)
  expect(await styles(paragraphs.nth(1))).toMatchObject({ indent: "0px", top: "0px", bottom: "0px" })
  expect(await styles(paragraphs.last())).toMatchObject({ indent: "0px", top: "0px", bottom: "8px" })
})

test("each heading uses its own rule and grid opt-out, including exact and minimum spacing", async ({ page }) => {
  await start(page, false, "# One\n## Two\n### Three\n#### Four\n##### Five\n###### Six\nEnd")
  const { output } = await capture(page, "export-html")
  const expectedPt = [32, 29.25, 20.25, 23.5, 20, 32]
  for (const [index, pt] of expectedPt.entries()) {
    const level = `h${index + 1}`
    const exported = await styles(output.locator(level))
    expect(exported).toEqual(await styles(page.locator(".cm-line.omd-" + level)))
    expect(parseFloat(exported.line)).toBeCloseTo(pt * 4 / 3, 1)
  }
})

test("the plus button opens a blank export draft without changing the original tab", async ({ page }) => {
  await start(page, false, "Original document")
  await page.getByRole("button", { name: "+", exact: true }).click()
  const editor = page.locator(".editor-host:not([hidden]) .cm-content")
  await expect(editor).toBeVisible()
  expect(await page.evaluate(() => window.__reviewControls.text())).toBe("")
  await page.evaluate(() => window.__reviewControls.setDocument("Export draft"))
  const { output } = await capture(page, "export-html")
  await expect(output.locator("p.omd-body")).toHaveText("Export draft")
  await page.getByRole("tab").filter({ hasText: "welcome.md" }).click()
  expect(await page.evaluate(() => window.__reviewControls.text())).toBe("Original document")
})

for (const command of ["export-html", "export-pdf", "export-image"]) {
  test(`${command} applies global alignment to every table despite authored column markers`, async ({ page }) => {
    const source = "| A | B |\n|:---|---:|\n| a | b |\n\nText\n\n| C | D |\n|---:|:---|\n| c | d |"
    await start(page, false, source)
    await page.evaluate(() => window.__omdAppTest.runMenuCommand("preferences"))
    for (const name of ["Typography", "Tables"]) {
      await page.getByRole("tab", { name, exact: true }).click()
    }
    await page.getByRole("group", { name: "Table contents", exact: true })
      .getByLabel("Alignment", { exact: true }).selectOption("center")
    await page.getByRole("button", { name: "Done", exact: true }).click()
    const { output } = await capture(page, command)
    await expect(output.locator("th, td")).toHaveCount(8)
    for (const cell of await output.locator("th, td").all()) {
      await expect(cell).toHaveCSS("text-align", "center")
    }
    expect(await page.evaluate(() => window.__reviewControls.text())).toBe(source)
    await output.close()
  })
}
