import { afterEach, expect, it } from "vitest"
import { EditorState } from "@codemirror/state"
import { EditorView } from "@codemirror/view"
import { mathContexts } from "../src/math/dom"
import { EMPTY_EQUATIONS } from "../src/math/model"
import { acceptSelectedAdditions, flushPendingReviewAction, navigateAddition } from "../src/review/commands"
let view: EditorView | undefined
afterEach(() => { view?.destroy(); document.body.replaceChildren() })
function mount() {
  const parent = document.createElement('div')
  document.body.appendChild(parent)
  view = new EditorView({ state: EditorState.create({ doc: '{++new++}', selection: { anchor: 4 } }), parent })
  mathContexts.set(view, { snapshot: EMPTY_EQUATIONS, revision: 1, pending: true })
  return view
}
function publish(view: EditorView) {
  mathContexts.set(view, { snapshot: { ...EMPTY_EQUATIONS, additions: [{ from: 0, to: 9 }] }, revision: 1, pending: false })
  flushPendingReviewAction(view)
}
it('waits for a fresh index before accepting without scanning synchronously', () => {
  const editor = mount()
  expect(acceptSelectedAdditions(editor)).toBe(true)
  expect(editor.state.doc.toString()).toBe('{++new++}')
  publish(editor)
  expect(editor.state.doc.toString()).toBe('new')
})
it('cancels a pending acceptance when selection changes', () => {
  const editor = mount()
  acceptSelectedAdditions(editor)
  editor.dispatch({ selection: { anchor: 0 } })
  publish(editor)
  expect(editor.state.doc.toString()).toBe('{++new++}')
})
it('cancels a pending acceptance when document identity changes', () => {
  const editor = mount()
  acceptSelectedAdditions(editor)
  editor.dispatch({ changes: { from: 4, insert: 'x' } })
  publish(editor)
  expect(editor.state.doc.toString()).toBe('{++nxew++}')
})
it('never accepts revisions in a read-only editor', () => {
  const editor = mount()
  editor.setState(EditorState.create({ doc: '{++new++}', selection: { anchor: 4 }, extensions: [EditorState.readOnly.of(true)] }))
  mathContexts.set(editor, { snapshot: { ...EMPTY_EQUATIONS, additions: [{ from: 0, to: 9 }] }, revision: 0, pending: false })
  expect(acceptSelectedAdditions(editor)).toBe(false)
  expect(editor.state.doc.toString()).toBe('{++new++}')
})

it('counts each navigation click while the fresh revision index is pending', () => {
  const editor = mount()
  const doc = 'X {++one++} {++two++} {++end++}'
  editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: doc }, selection: { anchor: 0 } })
  navigateAddition(editor, 1)
  navigateAddition(editor, 1)
  const additions = [2, 12, 22].map(from => ({ from, to: from + 9 }))
  mathContexts.set(editor, { snapshot: { ...EMPTY_EQUATIONS, additions }, revision: 2, pending: false })
  flushPendingReviewAction(editor)
  expect(editor.state.selection.main.head).toBe(doc.indexOf('two'))
  expect(editor.state.doc.toString()).toBe(doc)
})
