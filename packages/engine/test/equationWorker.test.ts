import { afterEach, describe, expect, it, vi } from "vitest"
import { EditorState } from "@codemirror/state"
import { EditorView } from "@codemirror/view"
import { equationExtension } from "../src/math/extension"
import { mathContexts } from "../src/math/dom"
import { EMPTY_EQUATIONS } from "../src/math/model"

class TestWorker {
  static instances: TestWorker[] = []
  onmessage: ((event: MessageEvent) => void) | null = null
  onerror: (() => void) | null = null
  postMessage = vi.fn()
  terminate = vi.fn()
  constructor() { TestWorker.instances.push(this) }
  reply(version: number) {
    this.onmessage?.({ data: { version, snapshot: EMPTY_EQUATIONS } } as MessageEvent)
  }
}
let view: EditorView | undefined
function mount() {
  vi.useFakeTimers()
  vi.stubGlobal("Worker", TestWorker)
  TestWorker.instances = []
  const parent = document.createElement("div")
  document.body.appendChild(parent)
  view = new EditorView({ state: EditorState.create({ doc: "prose", extensions: [equationExtension] }), parent })
  return { view, worker: TestWorker.instances[0] }
}
afterEach(() => { view?.destroy(); document.body.replaceChildren(); vi.useRealTimers(); vi.unstubAllGlobals() })

describe("equation worker scheduling", () => {
  it("coalesces rapid edits and never sends the full document on the typing path", async () => {
    const { view, worker } = mount()
    await vi.advanceTimersByTimeAsync(0)
    expect(worker.postMessage).toHaveBeenCalledTimes(1)
    expect(worker.postMessage.mock.calls[0][0].lines).toEqual(["prose"])
    for (let i = 0; i < 10; i++) view.dispatch({ changes: { from: view.state.doc.length, insert: "x" } })
    expect(worker.postMessage).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(159)
    expect(worker.postMessage).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(worker.postMessage).toHaveBeenCalledTimes(2)
    expect(worker.postMessage.mock.calls[1][0]).toMatchObject({ version: 10 })
    expect(worker.postMessage.mock.calls[1][0].lines).toBeUndefined()
    expect(worker.postMessage.mock.calls[1][0].changes).toBeDefined()
  })

  it("discards stale results and ignores replies after destroy", async () => {
    const { view, worker } = mount()
    await vi.advanceTimersByTimeAsync(0)
    view.dispatch({ changes: { from: 0, insert: "x" } })
    worker.reply(0)
    expect(mathContexts.get(view)?.pending).toBe(true)
    await vi.advanceTimersByTimeAsync(160)
    worker.reply(1)
    expect(mathContexts.get(view)?.pending).toBe(false)
    view.destroy()
    worker.reply(1)
    expect(mathContexts.has(view)).toBe(false)
    expect(worker.terminate).toHaveBeenCalledTimes(1)
  })

  it("defers publication requests until composition ends", async () => {
    const { view, worker } = mount()
    await vi.advanceTimersByTimeAsync(0)
    Object.defineProperty(view, "composing", { configurable: true, get: () => true })
    view.dispatch({ changes: { from: 0, insert: "中" } })
    await vi.advanceTimersByTimeAsync(320)
    expect(worker.postMessage).toHaveBeenCalledTimes(1)
    Object.defineProperty(view, "composing", { configurable: true, get: () => false })
    await vi.advanceTimersByTimeAsync(160)
    expect(worker.postMessage).toHaveBeenCalledTimes(2)
  })
})
