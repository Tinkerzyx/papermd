import { StateEffect } from "@codemirror/state"
import { Decoration, ViewPlugin, WidgetType, type DecorationSet, type EditorView, type ViewUpdate } from "@codemirror/view"
import { isLivePreview } from "../modes/livePreview"
import { mathContexts } from "../math/dom"
import { EMPTY_TABLE_INDEX, type TableIndex } from "./indexModel"

export const tableIndexUpdated = StateEffect.define<null>()
export const TABLE_INDEX_EVENT = "omd-table-index"
export function getTableIndex(view: EditorView): TableIndex {
  const context = mathContexts.get(view)
  return context?.pending ? EMPTY_TABLE_INDEX : context?.snapshot.tables ?? EMPTY_TABLE_INDEX
}
export function jumpToTable(view: EditorView, id: string): boolean {
  const table = getTableIndex(view).tables.find(entry => entry.id === id)
  if (!table) return false
  view.dispatch({ selection: { anchor: table.caption?.from ?? table.from }, scrollIntoView: true })
  view.focus()
  return true
}
class CaptionNumber extends WidgetType {
  constructor(readonly prefix: string, readonly warning: boolean) { super() }
  eq(other: CaptionNumber) { return this.prefix === other.prefix && this.warning === other.warning }
  toDOM() {
    const el = document.createElement("span")
    el.className = this.warning ? "omd-equation-warning" : "omd-table-number"
    el.textContent = this.prefix
    if (this.warning) el.title = "Duplicate table label"
    return el
  }
}
function decorations(view: EditorView): DecorationSet {
  if (!view.state.field(isLivePreview, false)) return Decoration.none
  const index = getTableIndex(view)
  const ranges = []
  for (const table of index.tables) {
    const caption = table.caption
    if (!caption || !view.visibleRanges.some(range => caption.from <= range.to && caption.to >= range.from)) continue
    ranges.push(Decoration.line({ class: "omd-table-caption", attributes: { "data-table-id": table.id, "data-table-number": String(table.number) } }).range(caption.from))
    const editing = view.state.selection.ranges.some(range => range.empty && range.from >= caption.from && range.from <= caption.to)
    if (editing) continue
    ranges.push(Decoration.replace({ widget: new CaptionNumber(table.captionPrefix, !!table.label && index.duplicates.includes(table.label)) }).range(caption.from, caption.titleFrom))
    if (caption.titleTo < caption.to || table.captionSuffix) ranges.push(Decoration.replace({ widget: table.captionSuffix ? new CaptionNumber(table.captionSuffix, false) : undefined }).range(caption.titleTo, caption.to))
  }
  return Decoration.set(ranges, true)
}
export const tableIndexExtension = ViewPlugin.fromClass(class {
  decorations: DecorationSet
  constructor(view: EditorView) { this.decorations = decorations(view) }
  update(update: ViewUpdate) {
    if (update.docChanged) {
      this.decorations = this.decorations.map(update.changes)
      return
    }
    if (mathContexts.get(update.view)?.pending && !update.transactions.some(tr => tr.reconfigured)) return
    if (update.selectionSet || update.viewportChanged || update.transactions.some(tr => tr.reconfigured || tr.effects.some(e => e.is(tableIndexUpdated)))) this.decorations = decorations(update.view)
  }
}, { decorations: plugin => plugin.decorations })
