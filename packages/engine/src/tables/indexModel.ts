import { readTableReference } from '../semantic/objectReferences'
export { readTableReference } from '../semantic/objectReferences'
export type { TableReference } from '../semantic/objectReferences'
import { createTableNumbering, tableNumberingOptions, tableCaptionAffixes, tableReferenceLabel } from "./numbering"
import { visibleInlineText } from "../semantic/inlineText"
import type { Text } from "@codemirror/state"
import type { SyntaxNode, Tree } from "@lezer/common"
import { parseComplexTableBlock } from "../parse/complexTable"

export interface TableCaption {
  readonly from: number
  readonly to: number
  readonly titleFrom: number
  readonly titleTo: number
  readonly title: string
}
export interface IndexedTable {
  readonly from: number
  readonly to: number
  readonly number: string
  readonly captionPrefix: string
  readonly captionSuffix: string
  readonly referenceText: string
  /** Generated IDs are projection-only; explicit labels remain stable across edits. */
  readonly id: string
  readonly label: string | null
  readonly caption: TableCaption | null
}
export interface TableIndex {
  readonly diagnostics?: readonly string[]
  readonly referencePrefix?: string
  readonly tables: readonly IndexedTable[]
  readonly targets: Readonly<Record<string, IndexedTable>>
  readonly duplicates: readonly string[]
}
export const EMPTY_TABLE_INDEX: TableIndex = { tables: [], targets: Object.create(null), duplicates: [] }
const CAPTION_PREFIX = /^(?:Table:|table:|:)[ \t]+/
const CAPTION_PREFIX_PROBE_CHARS = 8

export function isIndexedTable(node: SyntaxNode | null, doc: Text): boolean {
  return !!node && (node.name === "Table" || (node.name === "HTMLBlock" && !!parseComplexTableBlock(doc.sliceString(node.from, node.to))))
}

/** Associate only adjacent top-level blocks, never captions inside code or unrelated prose. */
export function extractTableIndex(tree: Tree, doc: Text): TableIndex {
  const options = tableNumberingOptions(tree, doc)
  const numbering = createTableNumbering(options, doc)
  const tables: IndexedTable[] = []
  const targets: Record<string, IndexedTable> = Object.create(null)
  const duplicates = new Set<string>()
  const usedCaptions = new Set<number>()
  for (let node = tree.topNode.firstChild; node; node = node.nextSibling) {
    numbering.heading(node)
    if (!isIndexedTable(node, doc)) continue
    const candidate = readTableCaption(node.prevSibling, doc, usedCaptions) ?? readTableCaption(node.nextSibling, doc, usedCaptions)
    if (candidate) usedCaptions.add(candidate.caption.from)
    const ordinal = tables.length + 1
    const number = numbering.next()
    const label = candidate?.label ?? null
    const entry: IndexedTable = { from: node.from, to: node.to, number, ...tableCaptionAffixes(number, options), referenceText: tableReferenceLabel(number, options.referencePrefix), label, id: label ?? `omd-table-${ordinal}`, caption: candidate?.caption ?? null }
    tables.push(entry)
    if (label) {
      if (Object.prototype.hasOwnProperty.call(targets, label)) duplicates.add(label)
      else targets[label] = entry
    }
  }
  const reserved = new Set(tables.flatMap(table => table.label ? [table.label] : []))
  const claimed = new Set<string>()
  const uniqueTables = tables.map((table, index) => {
    let id = table.id
    if (!table.label || claimed.has(id)) {
      id = `omd-table-${index + 1}`
      while (reserved.has(id) || claimed.has(id)) id += "-auto"
    }
    claimed.add(id)
    const entry = { ...table, id }
    if (table.label && targets[table.label] === table) targets[table.label] = entry
    return entry
  })
  return { tables: uniqueTables, targets, duplicates: [...duplicates], diagnostics: options.diagnostics, referencePrefix: options.referencePrefix }
}

export function readTableCaption(node: SyntaxNode | null, doc: Text, used?: ReadonlySet<number>) {
  if (!node || node.name !== "Paragraph" || used?.has(node.from)) return null
  if (!CAPTION_PREFIX.test(doc.sliceString(node.from, Math.min(node.to, node.from + CAPTION_PREFIX_PROBE_CHARS)))) return null
  const source = doc.sliceString(node.from, node.to)
  // A caption is its own paragraph. Additional Pandoc attributes are preserved in source.
  const prefix = CAPTION_PREFIX.exec(source)
  if (!prefix || source.includes("\n")) return null
  const attributes = /[ \t]*\{#([^\s{}]+)(?:[ \t]+[^{}]*)?\}[ \t]*$/.exec(source)
  const titleFrom = node.from + prefix[0].length
  const titleTo = node.from + (attributes?.index ?? source.trimEnd().length)
  if (titleTo <= titleFrom) return null
  return {
    label: attributes?.[1] ?? null,
    caption: { from: node.from, to: node.to, titleFrom, titleTo, title: visibleInlineText(doc, node, titleFrom, titleTo) },
  }
}

export function tableReferenceText(source: string, index: TableIndex): string {
  const reference = readTableReference(source)
  const target = reference && index.targets[reference.label]
  if (!target || (reference && index.duplicates.includes(reference.label))) {
    return reference?.suppressed ? "??" : tableReferenceLabel("??", index.referencePrefix ?? "Table")
  }
  return reference?.suppressed ? target.number : target.referenceText
}
