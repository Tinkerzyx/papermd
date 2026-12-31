import { describe, expect, it } from "vitest"
import { makeState } from "./helpers"
import { exportRichHtml } from "../src/export/html"

async function render(source: string) {
  const state = makeState(source)
  const html = await exportRichHtml(state, {
    typographyCss: "body{font-size:13pt}", customCss: "body{font-size:14pt}", standaloneLayout: "continuous",
  })
  expect(state.doc.toString()).toBe(source)
  expect(html.indexOf("font-size:13pt")).toBeGreaterThan(html.indexOf("font-size: 16px"))
  expect(html.indexOf("font-size:14pt")).toBeGreaterThan(html.indexOf("font-size:13pt"))
  return new DOMParser().parseFromString(html, "text/html").body
}

describe("rich export with editor typography", () => {
  it("keeps paragraph boundaries, hard breaks and independent formula lines", async () => {
    const doc = await render("开头\n正文 **加粗**  \n第三行\\\n第四行\n$x$ $y$\n下文\n\n$$\nz=1\n$$")
    expect(Array.from(doc.querySelectorAll("p.omd-body"), p => p.textContent)).toEqual(["开头", "正文 加粗", "第三行", "第四行", "下文"])
    expect(doc.querySelector("br")).toBeNull()
    expect(doc.querySelectorAll("p.omd-standalone-math mjx-container")).toHaveLength(2)
    expect(doc.querySelector(".omd-display-math mjx-container[display]")).toBeTruthy()
  })
  it("keeps multiline inline markup intact and leaves nested list paragraphs alone", async () => {
    const doc = await render("**first\nsecond**\nafter\n\n- item\n  continued")
    expect(doc.querySelector("strong")?.textContent).toBe("first\nsecond")
    expect(doc.querySelectorAll("strong")).toHaveLength(1)
    expect(doc.querySelectorAll(".omd-body")).toHaveLength(2)
    expect(doc.querySelector("li .omd-body")).toBeNull()
  })
  it("uses image spacing for standalone images without a caption", async () => {
    const doc = await render("![](https://example.com/a.png)\n\ntext ![](https://example.com/b.png)")
    expect(doc.querySelectorAll(".omd-image-line img")).toHaveLength(1)
    expect(doc.querySelectorAll(".omd-body img")).toHaveLength(1)
  })
})
