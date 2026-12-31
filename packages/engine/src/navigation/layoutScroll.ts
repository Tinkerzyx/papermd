import { syntaxTree } from "@codemirror/language"
import type { EditorSelection, SelectionRange, Text } from "@codemirror/state"
import { EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view"
import { compactInputLine } from "../compact/config"
import { livePreviewField } from "../decorations/build"
import { elementSpacingEnabled } from "../decorations/elementSpacing"
import { editorPerformancePolicy, performanceWindowChars } from "../performancePolicy"

const MAX_SETTLE_FRAMES = 60
const STABLE_MEASURES = 2
type Alignment = "nearest" | "start" | "end" | "center"
interface ScrollSource { doc: Text; selection: EditorSelection }
interface ScrollIntent extends ScrollSource { range: SelectionRange; frames: number; stable: number; y: Alignment }

/** A distant explicit jump can precede parsing and measurement of its spacing. */
class LayoutScroll {
  private target: ScrollIntent | null = null
  private candidate: ScrollSource | null = null
  private cancelled: ScrollSource | null = null
  private viewport: { from: number; to: number }
  private frame: number | null = null
  private stopped = false
  private cancel = () => {
    if (this.target || this.candidate) this.cancelled = { doc: this.view.state.doc, selection: this.view.state.selection }
    this.target = null
    this.candidate = null
  }
  private onScroll = () => {
    const scroll = this.view.scrollDOM
    // A return to the absolute start must win over a still-settling distant jump.
    if (this.target && scroll.scrollTop === 0) this.cancel()
  }

  constructor(private view: EditorView) {
    this.viewport = view.viewport
    if (!view.state.facet(elementSpacingEnabled)) return
    for (const event of ["wheel", "touchstart", "pointerdown"]) view.scrollDOM.addEventListener(event, this.cancel, { passive: true })
    // Observe manual scrolling before CodeMirror consumes a pending native scroll request.
    view.scrollDOM.addEventListener("scroll", this.onScroll, { passive: true, capture: true })
  }

  nativeScroll(range: SelectionRange, y: Alignment): boolean {
    if (!this.view.state.facet(elementSpacingEnabled)) return false
    const state = this.view.state
    if (this.cancelled?.doc === state.doc && this.cancelled.selection.eq(state.selection)) return true
    if (this.target && (this.target.range.head !== range.head || this.target.range.anchor !== range.anchor)) this.target = null
    if (!this.target) {
      const candidate = this.candidate?.doc === state.doc && this.candidate.selection.eq(state.selection) ? this.candidate : null
      if (!candidate) return false
      this.target = { doc: state.doc, selection: state.selection, range, frames: 0, stable: 0, y }
    }
    this.candidate = null
    this.target.y = y
    this.schedule()
    return false
  }

  update(update: ViewUpdate): void {
    if (!update.state.facet(elementSpacingEnabled)) return
    if (this.target && (update.state.doc !== this.target.doc || !update.state.selection.eq(this.target.selection))) this.target = null
    if (this.candidate && (update.state.doc !== this.candidate.doc || !update.state.selection.eq(this.candidate.selection))) this.candidate = null
    const head = update.state.selection.main.head
    const requested = update.transactions.some(tr => !tr.docChanged && (tr.scrollIntoView || (tr.selection && !tr.isUserEvent("select.pointer"))))
    if (requested || (this.cancelled && (this.cancelled.doc !== update.state.doc || !this.cancelled.selection.eq(update.state.selection)))) this.cancelled = null
    if (requested && (head < this.viewport.from || head > this.viewport.to)) this.candidate = { doc: update.state.doc, selection: update.state.selection }
    this.viewport = this.view.viewport
    this.schedule()
  }

  private visible(head: number): boolean {
    const rect = this.view.coordsAtPos(head), viewport = this.view.scrollDOM.getBoundingClientRect()
    return !!rect && (rect.bottom - rect.top > viewport.height
      ? rect.bottom > viewport.top && rect.top < viewport.bottom
      : rect.top >= viewport.top && rect.bottom <= viewport.bottom)
  }

  private ready(head: number): boolean {
    const state = this.view.state
    const radius = performanceWindowChars(editorPerformancePolicy(state))
    if (state.field(livePreviewField).pending.some(range => range.from <= head + radius && range.to >= head - radius)) return false
    const tree = syntaxTree(state)
    return tree.resolve(head, -1).name !== "Document" || tree.resolve(head, 1).name !== "Document"
      || state.field(compactInputLine, false) === state.doc.lineAt(head).from
  }

  private schedule(): void {
    if (this.stopped || this.frame !== null || !this.target) return
    this.frame = requestAnimationFrame(() => {
      this.frame = null
      const target = this.target
      if (!target || this.stopped || !this.view.dom.isConnected) return
      this.view.requestMeasure({ key: this, read: view => {
        if (view.state.doc !== target.doc || !view.state.selection.eq(target.selection) || !view.scrollDOM.clientHeight) return null
        const head = target.range.head
        return { visible: this.visible(head), ready: this.ready(head) }
      }, write: result => {
        if (this.target !== target || this.stopped) return
        target.frames++
        target.stable = result?.visible && result.ready ? target.stable + 1 : 0
        if (!result || target.stable >= STABLE_MEASURES || target.frames >= MAX_SETTLE_FRAMES) { this.target = null; return }
        queueMicrotask(() => {
          if (this.stopped || this.target !== target || this.view.state.doc !== target.doc || !this.view.state.selection.eq(target.selection)) return
          if (!result.visible) this.view.dispatch({ effects: EditorView.scrollIntoView(target.range, { y: target.y }) })
          this.schedule()
        })
      } })
    })
  }

  destroy(): void {
    this.stopped = true
    this.target = null
    this.candidate = null
    this.cancelled = null
    if (this.frame !== null) cancelAnimationFrame(this.frame)
    for (const event of ["wheel", "touchstart", "pointerdown"]) this.view.scrollDOM.removeEventListener(event, this.cancel)
    this.view.scrollDOM.removeEventListener("scroll", this.onScroll, true)
  }
}

export const layoutScrollStabilization = ViewPlugin.fromClass(LayoutScroll, {
  provide: plugin => EditorView.scrollHandler.of((view, range, options) => view.plugin(plugin)?.nativeScroll(range, options.y) ?? false),
})
