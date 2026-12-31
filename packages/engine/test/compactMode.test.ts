import { afterEach, describe, expect, it } from "vitest"
import { EditorSelection, EditorState } from "@codemirror/state"
import { forceParsing } from "@codemirror/language"
import { EditorView } from "@codemirror/view"
import { defaultKeymap, history, historyKeymap, undo, redo } from "@codemirror/commands"
import { keymap } from "@codemirror/view"
import { compactModeEnabled, editorExtensions, setCompactMode, setLivePreview } from "../src/index"
import { buildLiveDecorations, drainPendingLiveBuild, livePreviewField } from "../src/decorations/build"
import { compactMergeSpec, compactParagraphSpec } from "../src/compact/commands"
import { isStructuralBlank } from "../src/compact/semantics"
import { exitTableSpec } from "../src/format/tableKeymap"
import { makeState } from "./helpers"

const views: EditorView[] = []
afterEach(() => { views.splice(0).forEach(view => view.destroy()); document.body.replaceChildren() })

function editor(doc: string, at = 0) {
  const parent = document.body.appendChild(document.createElement("div"))
  const view = new EditorView({ parent, state: makeState(doc, [
    history(), keymap.of([...defaultKeymap, ...historyKeymap]), editorExtensions({ compactMode: true }),
  ], { anchor: at }) })
  views.push(view)
  drainPendingLiveBuild(view)
  return view
}

function press(view: EditorView, key: string, shiftKey = false) {
  view.contentDOM.dispatchEvent(new KeyboardEvent("keydown", { key, shiftKey, bubbles: true, cancelable: true }))
}

function foldedLines(view: EditorView): number[] {
  return view.state.field(livePreviewField).specs.filter(spec => spec.tag === "compact:gap")
    .map(spec => view.state.doc.lineAt(spec.from).number)
}

describe("compact Live editing", () => {
  it("folds structural gaps without changing source and restores them in Source or when disabled", () => {
    const source = "First\n\nSecond\n \t\n\nThird"
    const view = editor(source)
    const blankRows = () => [...view.contentDOM.querySelectorAll(".cm-line")].filter(line => !line.textContent?.trim()).length
    expect(blankRows()).toBe(0)
    expect(view.state.doc.toString()).toBe(source)
    view.dispatch(setLivePreview(false))
    expect(blankRows()).toBe(3)
    view.dispatch(setLivePreview(true))
    expect(blankRows()).toBe(0)
    view.dispatch({ effects: setCompactMode(false) })
    expect(compactModeEnabled(view.state)).toBe(false)
    expect(blankRows()).toBe(3)
  })

  it("creates one standard paragraph and ignores repeated Enter in its input row", () => {
    const view = editor("First", 5)
    press(view, "Enter")
    expect(view.state.doc.toString()).toBe("First\n\n")
    expect(view.state.selection.main.head).toBe(7)
    press(view, "Enter")
    expect(view.state.doc.toString()).toBe("First\n\n")
    expect(foldedLines(view)).toEqual([2])
    expect([...view.contentDOM.querySelectorAll(".cm-line")].filter(line => !line.textContent?.trim())).toHaveLength(1)
    view.dispatch({ changes: { from: 7, insert: "Second" }, selection: { anchor: 13 }, userEvent: "input.type" })
    expect(view.state.doc.toString()).toBe("First\n\nSecond")
    expect(foldedLines(view)).toEqual([2])
    expect(undo(view)).toBe(true)
    expect(view.state.doc.toString()).toBe("First\n\n")
    expect(undo(view)).toBe(true)
    expect(view.state.doc.toString()).toBe("First")
    expect(redo(view)).toBe(true)
    expect(view.state.doc.toString()).toBe("First\n\n")
  })

  it("splits prose and headings, while preserving Shift-Enter as a line break", () => {
    const view = editor("FirstSecond", 5)
    press(view, "Enter")
    expect(view.state.doc.toString()).toBe("First\n\nSecond")
    expect(view.state.selection.main.head).toBe(7)
    view.dispatch({ selection: { anchor: view.state.doc.length } })
    press(view, "Enter", true)
    expect(view.state.doc.toString()).toBe("First\n\nSecond\n")
    const heading = editor("# Heading", 9)
    press(heading, "Enter")
    expect(heading.state.doc.toString()).toBe("# Heading\n\n")
  })

  it.each(["Backspace", "Delete"])("merges only adjacent prose across hidden separators with %s, in one undo step", key => {
    const source = "First\n \t\n\nSecond"
    const view = editor(source, key === "Backspace" ? source.indexOf("Second") : 5)
    press(view, key)
    expect(view.state.doc.toString()).toBe("FirstSecond")
    expect(view.state.selection.main.head).toBe(5)
    expect(undo(view)).toBe(true)
    expect(view.state.doc.toString()).toBe(source)
    expect(foldedLines(view)).toEqual([2, 3])
  })

  it("allows Backspace to cancel an empty input paragraph", () => {
    const view = editor("First", 5)
    press(view, "Enter")
    press(view, "Backspace")
    expect(view.state.doc.toString()).toBe("First")
    expect(view.state.selection.main.head).toBe(5)
  })

  it("keeps one input row in an empty document or when inserting before the first paragraph", () => {
    const empty = editor("")
    press(empty, "Enter")
    press(empty, "Enter")
    expect(empty.state.doc.toString()).toBe("")
    const before = editor("First", 0)
    press(before, "Enter")
    expect(before.state.doc.toString()).toBe("\n\nFirst")
    expect(before.state.selection.main.head).toBe(0)
    press(before, "Enter")
    expect(before.state.doc.toString()).toBe("\n\nFirst")
  })

  it("skips gaps on horizontal selection moves and never trims copied source", () => {
    const source = "First\n\n\nSecond"
    const view = editor(source, 5)
    press(view, "ArrowRight")
    expect(view.state.selection.main.head).toBe(source.indexOf("Second"))
    press(view, "ArrowLeft")
    expect(view.state.selection.main.head).toBe(5)
    press(view, "ArrowRight", true)
    expect(view.state.selection.main.from).toBe(5)
    expect(view.state.selection.main.to).toBe(source.indexOf("Second"))
    expect(view.state.sliceDoc(view.state.selection.main.from, view.state.selection.main.to)).toBe("\n\n\n")
    view.dispatch({ selection: { anchor: 0, head: source.length } })
    expect(view.state.sliceDoc(view.state.selection.main.from, view.state.selection.main.to)).toBe(source)
  })

  it("clamps pointer-like destinations and handles leading/trailing or entirely blank documents", () => {
    const view = editor("\n\nFirst\n\n\nSecond\n\n", 2)
    view.dispatch({ selection: { anchor: 0 }, userEvent: "select.pointer" })
    expect(view.state.selection.main.head).toBe(2)
    view.dispatch({ selection: { anchor: view.state.doc.length }, userEvent: "select.pointer" })
    expect(view.state.selection.main.head).toBe(view.state.doc.length - 2)
    const blank = editor("\n\n")
    press(blank, "ArrowRight")
    expect(blank.state.selection.main.head).toBe(0)
    expect(foldedLines(blank)).toEqual([2, 3])
  })

  it("normalizes a source-mode separator caret when returning to Live", () => {
    const view = editor("First\n\nSecond", 5)
    view.dispatch(setLivePreview(false))
    view.dispatch({ selection: { anchor: 6 } })
    expect(view.state.selection.main.head).toBe(6)
    view.dispatch(setLivePreview(true))
    expect(view.state.selection.main.head).toBe(7)
    expect(foldedLines(view)).toEqual([2])
  })

  it("preserves internal blank lines in code, math, front matter and HTML", () => {
    const blocks = ["---\ntitle: test\n\nchapters: true\n---", "```js\nconst x = 1\n\nconst y = 2\n```", "```mermaid\ngraph LR\n\nA-->B\n```", "$$\nx+y\n\nz+w\n$$", "<pre>\ntext\n\n</pre>"]
    for (const block of blocks) {
      const source = `${block}\n\nTail`
      const view = editor(source, source.length)
      const gap = view.state.doc.lineAt(source.indexOf("\n\nTail") + 1).number
      expect(foldedLines(view), block).toEqual([gap])
      expect(view.state.doc.toString()).toBe(source)
    }
  })

  it("preserves structural list, quote, code and table Enter ownership", () => {
    const list = editor("- Item", 6)
    press(list, "Enter")
    expect(list.state.doc.toString()).toBe("- Item\n- ")
    press(list, "Enter")
    expect(list.state.doc.toString()).toBe("- Item\n")
    const quote = editor("> Item", 6)
    press(quote, "Enter")
    expect(quote.state.doc.toString()).toBe("> Item\n> ")
    press(quote, "Enter")
    expect(quote.state.doc.toString()).toBe("> Item\n")
    const code = editor("```js\nx\n\ny\n```", 6)
    press(code, "Enter")
    expect(code.state.doc.toString()).toBe("```js\n\nx\n\ny\n```")
    const tableSource = "| A |\n| --- |\n| B |\n\nTail"
    const table = editor(tableSource, tableSource.indexOf("B"))
    const exit = exitTableSpec(table.state)
    expect(exit).not.toBeNull()
    table.dispatch(exit!)
    expect(table.state.selection.main.head).toBe(tableSource.indexOf("\n\nTail") + 2)
    expect(foldedLines(table)).toHaveLength(2)
    expect(table.state.doc.toString()).toBe(tableSource.replace("\n\nTail", "\n\n\n\nTail"))
  })

  it("creates a standard prose paragraph when exiting a table into an existing separator", () => {
    const source = "| A |\n| --- |\n| B |\n\nTail"
    const view = editor(source, source.indexOf("B"))
    view.dispatch(exitTableSpec(view.state)!)
    view.dispatch(view.state.replaceSelection("New paragraph"))
    expect(view.state.doc.toString()).toBe("| A |\n| --- |\n| B |\n\nNew paragraph\n\nTail")
  })

  it("does not claim prose editing in source, literal regions, images, or read-only states", () => {
    const states = [
      makeState("Text", [editorExtensions({ compactMode: true, defaultLivePreview: false })], { anchor: 4 }),
      makeState("Text", [editorExtensions({ compactMode: true }), EditorState.readOnly.of(true)], { anchor: 4 }),
      makeState("```\nText\n```", [editorExtensions({ compactMode: true })], { anchor: 6 }),
      makeState("![Caption](image.png)", [editorExtensions({ compactMode: true })], { anchor: 10 }),
      makeState("Text `code`", [editorExtensions({ compactMode: true })], { anchor: 8 }),
      makeState("Text $x+y$", [editorExtensions({ compactMode: true })], { anchor: 7 }),
    ]
    for (const state of states) {
      expect(compactParagraphSpec(state)).toBeNull()
      expect(compactMergeSpec(state, false)).toBeNull()
    }
    const multi = makeState("First\n\nSecond", [editorExtensions({ compactMode: true }), EditorState.allowMultipleSelections.of(true)])
    expect(compactParagraphSpec(multi.update({ selection: EditorSelection.create([EditorSelection.cursor(1), EditorSelection.cursor(9)]) }).state)).toBeNull()
  })

  it("keeps paste bytes and incremental projections equal to a fresh build", () => {
    const view = editor("First\n\nSecond\n\nTail", 5)
    const edits = [
      { from: 5, insert: "\n\nPasted\n\n\n" },
      { from: 0, insert: "```\n" },
      { from: 0, to: 4, insert: "" },
      { from: 6, to: 7, insert: " " },
    ]
    for (const changes of edits) {
      view.dispatch({ changes, userEvent: "input.paste" })
      drainPendingLiveBuild(view)
      const compact = (specs: ReturnType<typeof buildLiveDecorations>["specs"]) => specs.filter(spec => spec.tag === "compact:gap").map(spec => [spec.from, spec.to])
      const live = view.state.field(livePreviewField)
      expect(compact(live.specs)).toEqual(compact(buildLiveDecorations(view.state).specs))
      expect(live.specs.length).toBe(live.deco.size)
    }
  })

  it("fails closed on blank rows beyond the available syntax tree", () => {
    const source = "First\n\n".repeat(10_000)
    const state = EditorState.create({ doc: source, extensions: editorExtensions({ compactMode: true }) })
    expect(isStructuralBlank(state, state.doc.line(state.doc.lines - 1))).toBe(false)
  })

  it("does not strand a caret when background parsing discovers its separator", () => {
    const source = "Paragraph text\n\n".repeat(20_000) + "Tail"
    const parent = document.body.appendChild(document.createElement("div"))
    const view = new EditorView({ parent, state: EditorState.create({ doc: source, extensions: editorExtensions({ compactMode: true }) }) })
    views.push(view)
    const blank = source.lastIndexOf("\n\n") + 1
    view.dispatch({ selection: { anchor: blank } })
    expect(view.state.selection.main.head).toBe(blank)
    forceParsing(view, source.length, 10_000)
    expect(view.state.selection.main.head).toBe(blank + 1)
  })
})
