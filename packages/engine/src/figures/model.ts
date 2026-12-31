import { figureLineSuffix } from "../semantic/imageLine"
import { readFigureReference } from '../semantic/objectReferences'
export { readFigureReference } from '../semantic/objectReferences'
import type { Text } from '@codemirror/state'
import type { SyntaxNode, Tree } from '@lezer/common'
import { imageParts } from '../semantic/image'
import { labelRange, visibleInlineText } from '../semantic/inlineText'
import { referenceContextForTree } from '../semantic/references'
import { createTableNumbering, tableNumberingOptions, tableCaptionAffixes, tableReferenceLabel } from '../tables/numbering'
import type { TableCaption } from '../tables/indexModel'

export interface IndexedFigure {
  readonly from: number; readonly to: number; readonly imageTo: number
  readonly src: string; readonly id: string; readonly label: string | null
  readonly number: string; readonly captionPrefix: string; readonly captionSuffix: string
  readonly referenceText: string; readonly caption: TableCaption
}
export interface FigureIndex {
  readonly figures: readonly IndexedFigure[]
  readonly targets: Readonly<Record<string, IndexedFigure>>
  readonly duplicates: readonly string[]
  readonly diagnostics: readonly string[]
  readonly referencePrefix: string
}
export const EMPTY_FIGURES: FigureIndex = { figures: [], targets: Object.create(null), duplicates: [], diagnostics: [], referencePrefix: 'Figure' }
/** Only standalone top-level images are figures; attributes remain untouched source. */
export function figureCandidate(node: SyntaxNode, source: { sliceString(from: number, to: number): string }) {
  if (node.name !== 'Paragraph' || node.parent?.name !== 'Document') return null
  const image = node.firstChild
  if (image?.name !== 'Image' || source.sliceString(node.from, image.from).trim()) return null
  const suffix = source.sliceString(image.to, node.to)
  const attributes = figureLineSuffix(suffix)
  if (!attributes) return null
  return { image, label: attributes.label }
}
export function extractFigureIndex(tree: Tree, doc: Text): FigureIndex {
  const options = tableNumberingOptions(tree, doc, 'figure')
  const numbering = createTableNumbering(options, doc)
  const refs = referenceContextForTree(tree, doc.length, (from, to) => doc.sliceString(from, to))
  const figures: IndexedFigure[] = [], targets: Record<string, IndexedFigure> = Object.create(null)
  const duplicates = new Set<string>(), claimed = new Set<string>()
  for (let node = tree.topNode.firstChild; node; node = node.nextSibling) {
    numbering.heading(node)
    const candidate = figureCandidate(node, doc)
    if (!candidate) continue
    const parts = imageParts(candidate.image, refs), label = labelRange(candidate.image, doc)
    if (!parts || !label || !parts.alt.trim()) continue
    const number = numbering.next()
    let id = candidate.label ?? `omd-figure-${figures.length + 1}`
    while (claimed.has(id)) id += '-auto'
    claimed.add(id)
    const figure: IndexedFigure = { from: node.from, to: node.to, imageTo: candidate.image.to, src: parts.src, id, label: candidate.label,
      number, ...tableCaptionAffixes(number, options), referenceText: tableReferenceLabel(number, options.referencePrefix),
      caption: { from: candidate.image.from, to: candidate.image.to, titleFrom: label.from, titleTo: label.to,
        title: visibleInlineText(refs, candidate.image, label.from, label.to) } }
    figures.push(figure)
    if (figure.label) { if (Object.prototype.hasOwnProperty.call(targets, figure.label)) duplicates.add(figure.label); else targets[figure.label] = figure }
  }
  return { figures, targets, duplicates: [...duplicates], diagnostics: options.diagnostics, referencePrefix: options.referencePrefix }
}
export function figureReferenceText(source: string, index = EMPTY_FIGURES): string {
  const ref = readFigureReference(source), target = ref && index.targets[ref.label]
  const number = !target || index.duplicates.includes(ref!.label) ? '??' : target.number
  return ref?.suppressed ? number : tableReferenceLabel(number, index.referencePrefix)
}
