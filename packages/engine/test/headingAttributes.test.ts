import { describe, expect, it } from "vitest"
import { syntaxTree } from "@codemirror/language"
import { createTableNumbering } from "../src/tables/numbering"
import { collectOutline } from "../src/outline"
import { collectDecorationSpecs } from "../src/decorations/build"
import { exportHtml, exportRichHtml } from "../src/export/html"
import { makeState } from "./helpers"

describe("heading attributes", () => {
  for (const heading of [
    "# 5 **光学测量**装置的信号分析模型 {#sec:chapter-five number=5}",
    "# 5 **光学测量**装置的信号分析模型 {#sec:chapter-five number='5'} ###",
    "5 **光学测量**装置的信号分析模型 {#sec:chapter-five number=\"5\"}\n===",
  ]) {
    it(`hides metadata while preserving formatting and source in ${heading}`, async () => {
      const doc = heading + "\n\nBody"
      const state = makeState(doc)
      expect(collectOutline(state).map(item => item.text)).toEqual(["5 光学测量装置的信号分析模型"])
      const folded = collectDecorationSpecs(state, 0, doc.length).filter(spec => spec.tag === "replace:HeadingAttributes")
      expect(folded).toHaveLength(1)
      expect(doc.slice(folded[0].from, folded[0].to)).toContain("{#sec:chapter-five")
      for (const html of [exportHtml(state), await exportRichHtml(state)]) {
        expect(html).toContain("<strong>光学测量</strong>")
        expect(html).not.toContain("number=")
        expect(html).not.toContain("{#sec:")
      }
      expect(state.doc.toString()).toBe(doc)
    })
  }

  it("retains explicit numbering and skips unnumbered headings without relying on visible text", () => {
    const state = makeState("# 2 Title {#sec:start number=5}\n\n# Interlude {.unnumbered}\n\n# Next {number='7'}")
    const counter = createTableNumbering({
      chapters: true, depth: 1, tableTitle: "Table", referencePrefix: "Table",
      template: "$$i$$", diagnostics: [],
    }, state.doc)
    const nodes = syntaxTree(state).topNode.getChildren("ATXHeading1")
    counter.heading(nodes[0])
    expect(counter.next()).toBe("5.1")
    counter.heading(nodes[1])
    expect(counter.next()).toBe("5.2")
    counter.heading(nodes[2])
    expect(counter.next()).toBe("7.1")
  })

  it("preserves literal braces, escaped attributes, code and incomplete metadata", () => {
    for (const text of ["Title {ordinary prose}", "Title \\{#literal}", "Title `{#literal}`", "Title {number=", "Title {#id} more text"]) {
      const state = makeState("# " + text)
      expect(collectDecorationSpecs(state, 0, state.doc.length).some(spec => spec.tag === "replace:HeadingAttributes")).toBe(false)
      expect(collectOutline(state)[0].text).toContain(text.replace("\\", "").replaceAll("`", ""))
    }
  })
})
