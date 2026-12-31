import { describe, expect, it } from "vitest"
import { EditorSelection, EditorState, Text } from "@codemirror/state"
import { markdownStructureParser } from "../src/parse/markdownStructure"
import { extractAdditions } from "../src/review/model"
import { acceptAdditionSpec, revisionDestination } from "../src/review/commands"
function additions(source: string) { return extractAdditions(markdownStructureParser().parse(source), Text.of(source.split("\n"))) }
function accept(source: string, from: number, to = from) {
  const state = EditorState.create({ doc: source, selection: EditorSelection.single(from, to) })
  const spec = acceptAdditionSpec(state, additions(source))
  return spec ? state.update(spec).state.doc.toString() : null
}
describe("CriticMarkup additions", () => {
  it("indexes complete multiline and nested additions while excluding verbatim syntax and escaped marks", () => {
    const source = 'Start {++one\n\n# Heading\n\n{++inner++}\n++}\n\n`{++code++}`\n\n```\n{++fenced++}\n```\n\n${++math++}$\n[link](https://example.test/{++path++})\n\\{++escaped++}\n{++unclosed'
    expect(additions(source).map(r => source.slice(r.from, r.to))).toEqual(['{++one\n\n# Heading\n\n{++inner++}\n++}', '{++inner++}'])
  })
  it("accepts the innermost containing revision for a cursor or inner text selection", () => {
    const source = 'A {++outer {++inner++} text++} Z'
    const from = source.indexOf('inner')
    expect(accept(source, from + 2)).toBe('A {++outer inner text++} Z')
    expect(accept(source, from, from + 3)).toBe('A {++outer inner text++} Z')
  })
  it("accepts multiple intersected revisions in one operation and otherwise does nothing", () => {
    const source = 'A {++first++} B {++second++} Z'
    expect(accept(source, source.indexOf('first') + 2, source.indexOf('second') + 2)).toBe('A first B second Z')
    expect(accept(source, 0)).toBeNull()
    expect(accept(source, 0, 1)).toBeNull()
    expect(accept(source, source.indexOf('{++'))).toBeNull()
  })
  it("navigates between full-document revisions with wraparound", () => {
    const source = 'A {++first++} B {++second++}'
    const records = additions(source)
    expect(revisionDestination(records, 0, 1)).toBe(records[0].from + 3)
    expect(revisionDestination(records, records[0].from + 3, 1)).toBe(records[1].from + 3)
    expect(revisionDestination(records, records[0].from + 3, -1)).toBe(records[1].from + 3)
  })
})

it("preserves source formatting and removes all selected delimiters in one undoable transaction", async () => {
  const { history, undo } = await import("@codemirror/commands")
  const { EditorView } = await import("@codemirror/view")
  const source = '{++**first**++} and {++second++}'
  const state = EditorState.create({ doc: source, extensions: [history()], selection: { anchor: 0, head: source.length } })
  const parent = document.createElement("div")
  document.body.appendChild(parent)
  const view = new EditorView({ state, parent })
  view.dispatch(acceptAdditionSpec(view.state, additions(source))!)
  expect(view.state.doc.toString()).toBe('**first** and second')
  undo(view)
  expect(view.state.doc.toString()).toBe(source)
  view.destroy()
  parent.remove()
})

it("keeps inline additions in table projections and strips multiline marks in both exports", async () => {
  const { makeState } = await import("./helpers")
  const { parseCell } = await import("../src/parse/cell")
  const { exportHtml, exportRichHtml } = await import("../src/export/html")
  expect(parseCell('{++**new**++}')[0].type).toBe('review-addition')
  const source = '{++\n# New\n\nParagraph **new**.\n\n| A |\n|---|\n| {++cell++} |\n++}\n\n`{++literal++}`'
  const state = makeState(source)
  for (const html of [exportHtml(state), await exportRichHtml(state)]) {
    expect(html).toContain('omd-review-addition')
    expect(html).toMatch(/<strong>.*new.*<\/strong>/s)
    expect(html).toContain('<code>{++literal++}</code>')
    expect(html).not.toContain('{++cell++}')
    expect(html).not.toContain('++}</p>')
  }
})
