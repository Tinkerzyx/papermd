import { describe, expect, it } from "vitest"
import { EditorView } from "@codemirror/view"
import { EditorState } from "@codemirror/state"
import { editorExtensions } from "../src/index"
import { drainPendingLiveBuild } from "../src/decorations/build"

// Rendered paragraph classes, rather than inserting whitespace into Markdown.
describe("body paragraph layout", () => {
  it("marks body paragraphs but excludes headings, code, tables and formula-only lines", () => {
    const doc = "# Heading\n\n正文 English text\ncontinued\n$x+y$\n$z$ $w$\n正文 $a$\n\n$x+y$\n\n$$\nx+y\n$$\n\n```\ncode\n```\n\nTail"
    const parent = document.createElement("div")
    document.body.appendChild(parent)
    const view = new EditorView({ state: EditorState.create({ doc, selection: { anchor: doc.length }, extensions: [editorExtensions()] }), parent })
    drainPendingLiveBuild(view)
    const first = [...view.dom.querySelectorAll(".omd-body-first")].map(el => el.textContent)
    expect(first).toContain("正文 English text")
    expect(first).toContain("continued")
    expect(first).toContain("正文 $a$")
    expect(first).not.toContain("$z$ $w$")
    expect(first).not.toContain("$x+y$")
    expect(first).not.toContain("Heading")
    expect(view.state.doc.toString()).toBe(doc)
    view.destroy()
    parent.remove()
  })
})
