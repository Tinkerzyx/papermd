import { readFigureReference, figureReferenceText, EMPTY_FIGURES } from "../figures/model"
import { readTableReference, tableReferenceText, EMPTY_TABLE_INDEX, type IndexedTable } from "../tables/indexModel"
import type { EquationSnapshot } from "../math/model"
import { prepareMath } from "../math/model"
import { escapeHtml } from "./primitives"

export function referenceHtml(source: string, snapshot: EquationSnapshot): string {
  const figure = readFigureReference(source)
  if (figure) {
    const index = snapshot.figures ?? EMPTY_FIGURES, target = index.targets[figure.label]
    const text = escapeHtml(figureReferenceText(source, index))
    return target && !index.duplicates.includes(figure.label) ? `<a class="omd-equation-ref" href="#${escapeHtml(target.id)}">${text}</a>`
      : `<span class="omd-equation-warning">${text}</span>`
  }
  const reference = readTableReference(source)
  if (!reference) return escapeHtml(prepareMath(source, false, snapshot).tex)
  const index = snapshot.tables ?? EMPTY_TABLE_INDEX
  const text = escapeHtml(tableReferenceText(source, index))
  const target = index.targets[reference.label]
  if (!target || index.duplicates.includes(reference.label)) return `<span class="omd-equation-warning">${text}</span>`
  return `<a class="omd-equation-ref" href="#${escapeHtml(target.id)}">${text}</a>`
}
export function indexedTableHtml(table: IndexedTable | undefined, body: string, caption: string): string {
  if (!table) return body
  return `<figure class="omd-indexed-table" id="${escapeHtml(table.id)}">${table.caption ? `<figcaption>${escapeHtml(table.captionPrefix)}${caption}${escapeHtml(table.captionSuffix)}</figcaption>` : ""}${body}</figure>`
}
