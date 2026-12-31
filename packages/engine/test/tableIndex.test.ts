import { describe, expect, it } from "vitest"
import { Text } from "@codemirror/state"
import { markdownStructureParser } from "../src/parse/markdownStructure"
import { extractTableIndex, tableReferenceText } from "../src/tables/indexModel"
const table = "| A | B |\n|---|---|\n| 1 | 2 |"
function index(source: string) { return extractTableIndex(markdownStructureParser().parse(source), Text.of(source.split("\n"))) }
describe("table index", () => {
  it("associates captions on either side, numbers tables and retains exact stable identifiers", () => {
    const result = index(`Table: Rates {#tbl:rates}\n\n${table}\n\n${table}\n\n: Concentrations {#tbl-conc}`)
    expect(result.tables.map(t => [t.number, t.label, t.caption?.title])).toEqual([["1", "tbl:rates", "Rates"], ["2", "tbl-conc", "Concentrations"]])
    expect(tableReferenceText("[-@tbl:rates]", result)).toBe("1")
    expect(tableReferenceText("[@tbl:rates]", result)).toBe("Table 1")
    expect(tableReferenceText("@tbl-conc", result)).toBe("Table 2")
  })
  it("does not capture ordinary prose or code and reports duplicate labels", () => {
    const result = index(`Table: Unrelated\n\nText\n\n${table}\n\nTable: First {#tbl:a}\n\n${table}\n\nTable: Duplicate {#tbl:a}\n\n${table}\n\n\x60\x60\x60\nTable: Fake\n${table}\n\x60\x60\x60`)
    expect(result.tables).toHaveLength(3)
    expect(result.duplicates).toEqual(["tbl:a"])
    expect(tableReferenceText("[-@tbl:missing]", result)).toBe("??")
  })
})

describe("table export and parser compatibility", () => {
  it("recognizes references outside code and preserves unrelated citations", () => {
    const source = "See [@tbl:a], [-@tbl:a] and @tbl-b; `[@tbl:a]` [@author2024] \\@tbl-c"
    const tree = markdownStructureParser().parse(source)
    const refs: string[] = []
    tree.iterate({ enter(node) { if (node.name === "EquationReference") refs.push(source.slice(node.from, node.to)) } })
    expect(refs).toEqual(["[@tbl:a]", "[-@tbl:a]", "@tbl-b"])
  })
  it("exports semantic titles, stable anchors and clickable references in sync and rich HTML", async () => {
    const { makeState } = await import("./helpers")
    const { exportHtml, exportRichHtml } = await import("../src/export/html")
    const state = makeState(`See [-@tbl:a].\n\nTable: **Rates** $x$ {#tbl:a}\n\n${table}`)
    const sync = exportHtml(state)
    expect(sync).toContain('<figure class="omd-indexed-table" id="tbl:a">')
    expect(sync).toContain('<figcaption>Table 1. <strong>Rates</strong>')
    expect(sync).toContain('href="#tbl:a">1</a>')
    expect(sync).not.toContain("{#tbl:a}")
    const rich = await exportRichHtml(state)
    expect(rich).toMatch(/<figcaption>Table 1\. <strong>Rates<\/strong>.*mjx-container/s)
    expect(rich).toContain('href="#tbl:a">1</a>')
    expect(rich).not.toContain("{#tbl:a}")
    expect(rich.match(/<figcaption>/g)).toHaveLength(1)
  })
  it("keeps generated anchors unique even when source labels collide", () => {
    const result = index(`${table}\n\nTable: Named {#omd-table-1}\n\n${table}\n\nTable: Again {#omd-table-1}\n\n${table}`)
    expect(new Set(result.tables.map(t => t.id)).size).toBe(3)
    expect(result.duplicates).toEqual(["omd-table-1"])
  })
})

describe("chapter table numbering", () => {
  const metadata = "---\nchapters: true\nchaptersDepth: 1\nnumberSections: false\ntableTitle: 表\ntblPrefix: 表\ntableTemplate: '$$tableTitle$$$$i$$ $$t$$'\n---\n\n"
  it("honors document metadata, explicit chapter number, title template and stable references", () => {
    const result = index(`${metadata}# 5 Chapter {#sec:five number=5}\n\nTable: ==Rates== {#tbl:rates}\n\n${table}\n\n## 5.2 Details\n\n${table}\n\n# 6 Next {number=6}\n\n${table}`)
    expect(result.tables.map(t => t.number)).toEqual(["5.1", "5.2", "6.1"])
    expect(tableReferenceText("[-@tbl:rates]", result)).toBe("5.1")
    expect(tableReferenceText("[@tbl:rates]", result)).toBe("表5.1")
    expect(result.tables[0].caption?.title).toBe("Rates")
  })
  it("counts unnumbered chapter titles and supports chapter depth without resetting on deeper sections", () => {
    const result = index(`---\nchapters: true\nchaptersDepth: 2\n---\n\n# Chapter\n\n## Section\n\n${table}\n\n### Detail\n\n${table}\n\n## Second\n\n${table}`)
    expect(result.tables.map(t => t.number)).toEqual(["1.1.1", "1.1.2", "1.2.1"])
  })
  it("can disable chapters and honors the explicit number over the heading text", () => {
    expect(index(`${metadata}# 2 Title {number=5}\n\n${table}`).tables[0].number).toBe("5.1")
    expect(index(`---\nchapters: false\n---\n\n# 5 Title\n\n${table}`).tables[0].number).toBe("1")
  })
})

it("preserves chapter numbers and Chinese caption templates in rich exports", async () => {
  const { makeState } = await import("./helpers")
  const { exportHtml, exportRichHtml } = await import("../src/export/html")
  const source = `---\nchapters: true\ntableTitle: 表\ntblPrefix: 表\ntableTemplate: '$$tableTitle$$$$i$$ $$t$$'\n---\n\n# 5 Chapter {number=5}\n\nSee [@tbl:a].\n\nTable: ==Rates== {#tbl:a}\n\n${table}`
  const state = makeState(source)
  for (const html of [exportHtml(state), await exportRichHtml(state)]) {
    expect(html).toContain('<figcaption>表5.1 <mark>Rates</mark></figcaption>')
    expect(html).toContain('href="#tbl:a">表5.1</a>')
    expect(html).not.toContain('figcaption mark{background:transparent;')
  }
})

it("reports invalid metadata and unsupported templates without losing table discovery", () => {
  const invalid = index(`---\nchapters: [broken\n---\n\n${table}`)
  expect(invalid.tables).toHaveLength(1)
  expect(invalid.diagnostics?.length).toBeGreaterThan(0)
  const template = index(`---\ntableTemplate: '$$unknown$$ $$t$$'\n---\n\n${table}`)
  expect(template.diagnostics).toEqual(["Unsupported tableTemplate; using the default caption format"])
})
