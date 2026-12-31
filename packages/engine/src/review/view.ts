import { StateEffect } from "@codemirror/state"
import { Decoration, ViewPlugin, type DecorationSet, type EditorView, type ViewUpdate } from "@codemirror/view"
import { mathContexts } from "../math/dom"
import { isLivePreview } from "../modes/livePreview"
import { REVISION_MARK_LENGTH, type Addition } from "./model"

export const reviewIndexUpdated = StateEffect.define<null>()
function currentAdditions(view: EditorView): readonly Addition[] {
  return view.state.field(isLivePreview, false) ? mathContexts.get(view)?.snapshot.additions ?? [] : []
}
function decorations(view: EditorView): DecorationSet {
  const ranges = []
  for (const r of currentAdditions(view)) {
    for (const visible of view.visibleRanges) {
      const from = Math.max(visible.from, r.from + REVISION_MARK_LENGTH)
      const to = Math.min(visible.to, r.to - REVISION_MARK_LENGTH)
      if (from < to) ranges.push(Decoration.mark({ class: "omd-review-addition" }).range(from, to))
    }
    for (const [from, to] of [[r.from, r.from + REVISION_MARK_LENGTH], [r.to - REVISION_MARK_LENGTH, r.to]]) {
      if (view.visibleRanges.some(v => from >= v.from && to <= v.to)) ranges.push(Decoration.replace({}).range(from, to))
    }
  }
  return Decoration.set(ranges, true)
}
/** Only visible decorations and widget DOM are touched on the main thread. */
export const reviewExtension = ViewPlugin.fromClass(class {
  decorations: DecorationSet
  constructor(private view: EditorView) { this.decorations = decorations(view); this.measureBlocks() }
  update(update: ViewUpdate) {
    const reconfigured = update.transactions.some(tr => tr.reconfigured)
    const fresh = update.transactions.some(tr => tr.effects.some(e => e.is(reviewIndexUpdated)))
    if (update.docChanged) this.decorations = this.decorations.map(update.changes)
    else if (reconfigured || fresh || update.viewportChanged && !mathContexts.get(this.view)?.pending) this.decorations = decorations(this.view)
    if (update.docChanged || update.viewportChanged || reconfigured || fresh) this.measureBlocks()
  }
  private measureBlocks() {
    this.view.requestMeasure({ key: this, read: view => {
      if (view.state.field(isLivePreview, false) && mathContexts.get(view)?.pending) return []
      const additions = currentAdditions(view)
      return [...view.dom.querySelectorAll<HTMLElement>(".omd-block")].map(el => {
        const pos = view.posAtDOM(el)
        return { el, active: additions.some(r => pos >= r.from + REVISION_MARK_LENGTH && pos < r.to - REVISION_MARK_LENGTH) }
      })
    }, write: blocks => { for (const { el, active } of blocks) el.classList.toggle("omd-review-addition", active) } })
  }
}, { decorations: plugin => plugin.decorations })
