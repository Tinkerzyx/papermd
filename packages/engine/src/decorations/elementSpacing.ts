import { Facet, type EditorState } from "@codemirror/state"
import type { SyntaxNode } from "@lezer/common"
import { compactInputLine } from "../compact/config"
import { isStructuralBlank } from "../compact/semantics"
import { figureCandidate } from "../figures/model"
import { isMathOnlyBodyLine } from "../semantic/bodyLine"
import { isIndexedTable, readTableCaption } from "../tables/indexModel"
import { lineDeco, type DecoSpec } from "./types"

/** Vertical geometry must be direct StateField output, independent of the drawn viewport. */
export const elementSpacingEnabled = Facet.define<boolean, boolean>({ combine: values => values[0] ?? false })

export function paragraphSpacing(node: SyntaxNode, state: EditorState, out: DecoSpec[], from: number, to: number): void {
  if (!state.facet(elementSpacingEnabled) || node.parent?.name !== "Document") return
  const image = !!figureCandidate(node, state.doc)
  const caption = !image && readTableCaption(node, state.doc)
    && (isIndexedTable(node.prevSibling, state.doc) || isIndexedTable(node.nextSibling, state.doc))
  for (let pos = state.doc.lineAt(Math.max(from, node.from)).from; pos <= Math.min(to, node.to);) {
    const line = state.doc.lineAt(pos)
    if (line.text.trim()) {
      const kind = image ? "image" : caption ? "table-caption"
        : isMathOnlyBodyLine(node, state, line.from, line.to) ? "inline-math" : "body"
      addSpacing(out, line.from, kind)
    }
    pos = line.to + 1
  }
}

export function inputParagraphSpacing(state: EditorState, out: DecoSpec[], from: number, to: number): void {
  if (!state.facet(elementSpacingEnabled)) return
  const input = state.field(compactInputLine, false)
  if (input === null || input === undefined || input < from || input > to) return
  if (!state.doc.length || isStructuralBlank(state, state.doc.lineAt(input))) addSpacing(out, input, "body")
}

function addSpacing(out: DecoSpec[], from: number, kind: string): void {
  const className = `omd-spacing-${kind}`
  out.push({ from, to: from, tag: `line:${className}`, deco: lineDeco(className) })
}
