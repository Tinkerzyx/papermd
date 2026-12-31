import { EditorView } from "@codemirror/view"

function view(): EditorView {
  const element = document.querySelector<HTMLElement>('.editor-host:not([hidden]) .cm-editor')
  const editor = element && EditorView.findFromDOM(element)
  if (!editor) throw new Error("Active test editor unavailable")
  return editor
}
declare global {
  interface Window {
    __reviewControls: {
      view(): EditorView
    setDocument(source: string): void
      select(anchor: number, head?: number): void
      text(): string
      head(): number
      type(text: string): number
    }
  }
}
window.__reviewControls = {
  view,
  setDocument(source) { const editor = view(); editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: source }, selection: { anchor: 0 } }) },
  select(anchor, head = anchor) { const editor = view(); editor.dispatch({ selection: { anchor, head }, scrollIntoView: true }); editor.focus() },
  text() { return view().state.doc.toString() },
  head() { return view().state.selection.main.head },
  type(text) {
    const editor = view(), head = editor.state.selection.main.head
    const started = performance.now()
    editor.dispatch({ changes: { from: head, insert: text }, selection: { anchor: head + text.length }, userEvent: "input.type" })
    return performance.now() - started
  },
}
