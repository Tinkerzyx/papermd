import { afterEach, expect, it, vi } from "vitest"
import { EditorState } from "@codemirror/state"
import { EditorView } from "@codemirror/view"
import { equationReferencePreview } from "../src/math/referencePreview"
import { mathContexts } from "../src/math/dom"
import { EMPTY_EQUATIONS } from "../src/math/model"
const renderer = vi.hoisted(() => ({ render: vi.fn<() => Promise<string>>() }))
vi.mock('../src/math/renderer', () => ({ renderMathMarkup: renderer.render }))
let view: EditorView | undefined
afterEach(() => { view?.destroy(); document.body.replaceChildren(); vi.useRealTimers() })
it('never resurrects an async preview after pointer leave and cleans up fading bubbles', async () => {
  vi.useFakeTimers()
  const pending: ((html: string) => void)[] = []
  renderer.render.mockImplementation(() => new Promise<string>(done => { pending.push(done) }))
  const parent = document.createElement('div')
  document.body.appendChild(parent)
  view = new EditorView({ state: EditorState.create({ extensions: [equationReferencePreview] }), parent })
  const equation = { from: 0, to: 0, tex: 'x', number: '1', labels: ['eq:x'] }
  mathContexts.set(view, { snapshot: { ...EMPTY_EQUATIONS, targets: { 'eq:x': equation } }, revision: 1, pending: false })
  const anchor = document.createElement('a')
  anchor.dataset.equationRef = 'eq:x'
  view.dom.appendChild(anchor)
  anchor.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }))
  expect(document.querySelector('[role=tooltip]')).not.toBeNull()
  expect(pending).toHaveLength(2)
  anchor.dispatchEvent(new PointerEvent('pointerout', { bubbles: true }))
  for (const resolve of pending.splice(0)) resolve('<svg></svg>')
  await vi.runAllTimersAsync()
  expect(document.querySelector('.omd-equation-preview.is-visible')).toBeNull()
  anchor.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }))
  expect(document.querySelectorAll('[role=tooltip]')).toHaveLength(1)
  view.destroy()
  for (const resolve of pending.splice(0)) resolve('<svg></svg>')
  await Promise.resolve()
  await vi.runAllTimersAsync()
  expect(document.querySelectorAll('[role=tooltip]')).toHaveLength(0)
})
