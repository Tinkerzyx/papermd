import { Decoration, ViewPlugin, type DecorationSet, type EditorView, type ViewUpdate } from '@codemirror/view'
import { mathContexts } from '../math/dom'
import { isLivePreview } from '../modes/livePreview'
import { tableIndexUpdated } from '../tables/indexView'
import { renderTableCellContent } from '../decorations/widgets/tableCell'
import { EMPTY_FIGURES, type IndexedFigure } from './model'

export function getFigureIndex(view: EditorView) {
  const context = mathContexts.get(view)
  return context?.pending ? EMPTY_FIGURES : context?.snapshot.figures ?? EMPTY_FIGURES
}
export function jumpToFigure(view: EditorView, id: string): boolean {
  const figure = getFigureIndex(view).figures.find(f => f.id === id)
  if (!figure) return false
  view.dispatch({ selection: { anchor: figure.from }, scrollIntoView: true })
  view.focus()
  return true
}
function decorations(view: EditorView): DecorationSet {
  if (!view.state.field(isLivePreview, false)) return Decoration.none
  const ranges = []
  for (const f of getFigureIndex(view).figures) {
    if (!view.visibleRanges.some(v => v.from <= f.to && v.to >= f.from)) continue
    ranges.push(Decoration.line({ class: 'omd-figure-line' }).range(view.state.doc.lineAt(f.from).from))
    if (f.imageTo < f.to && !view.state.selection.ranges.some(r => r.empty && r.from >= f.from && r.from <= f.to)) {
      ranges.push(Decoration.replace({}).range(f.imageTo, f.to))
    }
  }
  return Decoration.set(ranges, true)
}
export const figureExtension = ViewPlugin.fromClass(class {
  decorations: DecorationSet
  private captions = new WeakMap<HTMLElement, string>()
  constructor(private view: EditorView) { this.decorations = decorations(view); this.measure() }
  update(update: ViewUpdate) {
    const fresh = update.transactions.some(tr => tr.effects.some(e => e.is(tableIndexUpdated)))
    if (update.docChanged) this.decorations = this.decorations.map(update.changes)
    else if (fresh || update.viewportChanged || update.selectionSet || update.transactions.some(tr => tr.reconfigured)) {
      if (!mathContexts.get(this.view)?.pending) this.decorations = decorations(this.view)
    }
    this.measure()
  }
  private measure() {
    this.view.requestMeasure({ key: this, read: view => {
      if (mathContexts.get(view)?.pending) return []
      const figures = view.state.field(isLivePreview, false) ? getFigureIndex(view).figures : []
      return [...view.dom.querySelectorAll<HTMLElement>('.omd-image-wrap')].map(wrap => {
        const pos = view.posAtDOM(wrap)
        return { wrap, figure: figures.find(f => pos >= f.from && pos < f.imageTo) }
      })
    }, write: entries => {
      let changed = false
      for (const { wrap, figure } of entries) changed = this.caption(wrap, figure) || changed
      if (changed) this.view.requestMeasure()
    } })
  }
  private caption(wrap: HTMLElement, figure: IndexedFigure | undefined): boolean {
    const existing = wrap.querySelector('.omd-figure-caption')
    if (!figure) { existing?.remove(); this.captions.delete(wrap); return !!existing }
    const source = this.view.state.sliceDoc(figure.caption.titleFrom, figure.caption.titleTo)
    const warning = !!figure.label && getFigureIndex(this.view).duplicates.includes(figure.label)
    const key = `${figure.captionPrefix}:${source}:${figure.captionSuffix}:${warning}`
    if (this.captions.get(wrap) === key && existing) return false
    existing?.remove()
    const caption = document.createElement('span')
    caption.className = 'omd-figure-caption'
    if (warning) { caption.classList.add('omd-equation-warning'); caption.title = `Duplicate figure label: ${figure.label}` }
    caption.appendChild(document.createTextNode(figure.captionPrefix))
    renderTableCellContent(caption, source, this.view.state.facet(imageResolver))
    caption.appendChild(document.createTextNode(figure.captionSuffix))
    wrap.appendChild(caption)
    this.captions.set(wrap, key)
    return true
  }
}, { decorations: plugin => plugin.decorations })
import { imageResolver } from '../decorations/widgets/image'
