import { flushPendingReviewAction, cancelPendingReviewAction } from "../review/commands"
import { reviewIndexUpdated } from "../review/view"
import { TABLE_INDEX_EVENT, tableIndexUpdated } from "../tables/indexView"
import { ChangeSet, type Text } from "@codemirror/state"
import { ViewPlugin, type EditorView, type ViewUpdate } from "@codemirror/view"
import { mathContexts, mathViews, refreshMathView } from "./dom"
import { EMPTY_EQUATIONS, type EquationSnapshot } from "./model"
import { createEquationProcessor } from "./processor"

const EQUATION_UPDATE_DELAY_MS = 160
const EQUATION_PARSE_SLICE_MS = 4

/** Per-view worker, coalesced edits and versioned replies; no document scan in update(). */
export const equationExtension = ViewPlugin.fromClass(class {
  private worker: Worker | null = null
  private timer: ReturnType<typeof setTimeout> | undefined
  private pending: ChangeSet | null = null
  private sentDoc: Text | null = null
  private revision = 0
  private alive = true
  private processor: ReturnType<typeof createEquationProcessor> | null = null
  constructor(private view: EditorView) {
    mathViews.set(view.dom, view)
    mathContexts.set(view, { snapshot: EMPTY_EQUATIONS, revision: 0, pending: true })
    if (typeof Worker !== "undefined") {
      try {
        this.worker = new Worker(new URL("./index.worker.ts", import.meta.url), { type: "module" })
        this.worker.onmessage = (event: MessageEvent<{ version: number; snapshot?: EquationSnapshot; error?: string }>) => {
          if (event.data.version !== this.revision || !this.alive) return
          if (event.data.snapshot) this.publish(event.data.snapshot)
          else this.failure(event.data.error ?? "Equation index failed")
        }
        this.worker.onerror = () => this.failure("Equation worker unavailable")
      } catch { this.worker = null }
    }
    this.schedule(0)
  }
  update(update: ViewUpdate) {
    if (!update.docChanged) return
    this.revision++
    const context = mathContexts.get(this.view)!
    context.revision = this.revision
    context.pending = true
    this.pending = this.pending ? this.pending.compose(update.changes) : update.changes
    this.schedule(EQUATION_UPDATE_DELAY_MS)
  }
  private schedule(delay: number) {
    clearTimeout(this.timer)
    this.timer = setTimeout(() => {
      if (this.view.composing) { this.schedule(EQUATION_UPDATE_DELAY_MS); return }
      this.flush()
    }, delay)
  }
  private flush() {
    const version = this.revision
    const doc = this.view.state.doc
    const changes = this.pending
    this.pending = null
    if (this.worker) {
      this.worker.postMessage(this.sentDoc
        ? { version, changes: changes?.toJSON() }
        : { version, lines: doc.toJSON() })
    } else {
      this.processor ??= createEquationProcessor()
      if (this.sentDoc && changes) this.processor.change(changes.toJSON())
      else this.processor.open(doc)
      const advance = () => {
        if (!this.alive || version !== this.revision) return
        const deadline = performance.now() + EQUATION_PARSE_SLICE_MS
        do {
          const snapshot = this.processor!.step()
          if (snapshot) { this.publish(snapshot); return }
        } while (performance.now() < deadline)
        this.timer = setTimeout(advance, 0)
      }
      this.timer = setTimeout(advance, 0)
    }
    this.sentDoc = doc
  }
  private publish(snapshot: EquationSnapshot) {
    mathContexts.set(this.view, { snapshot, revision: this.revision, pending: false })
    this.view.dom.removeAttribute("data-equation-index-error")
    refreshMathView(this.view)
    this.view.dispatch({ effects: [tableIndexUpdated.of(null), reviewIndexUpdated.of(null)] })
    this.view.dom.dispatchEvent(new CustomEvent(TABLE_INDEX_EVENT, { bubbles: true }))
    flushPendingReviewAction(this.view)
  }
  private failure(message: string) {
    this.worker?.terminate()
    this.worker = null
    this.sentDoc = null
    this.pending = null
    this.view.dom.dataset.equationIndexError = message
    this.schedule(0)
  }
  destroy() {
    this.alive = false
    clearTimeout(this.timer)
    this.worker?.terminate()
    cancelPendingReviewAction(this.view)
    mathContexts.delete(this.view)
    mathViews.delete(this.view.dom)
  }
})
