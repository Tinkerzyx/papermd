import { syntaxTree, syntaxTreeAvailable } from "@codemirror/language"
import type { EditorState, Line } from "@codemirror/state"
import type { SyntaxNode } from "@lezer/common"
import { VERBATIM_NODES } from "../parse/verbatim"
import { figureCandidate } from "../figures/model"

/** Blank separators are syntax-aware; unknown and literal regions stay editable. */
export function isStructuralBlank(state: EditorState, line: Line): boolean {
  if (!/^[ \t]*$/.test(line.text)) return false
  const tree = syntaxTree(state)
  // Lazy nested code grammars can invalidate global fragment coverage after the
  // surrounding Markdown is already known. Use that outer tree's local coverage
  // and ancestors; never infer a separator beyond its parsed extent.
  if (tree.length < Math.min(state.doc.length, line.to + 1)) return false
  const container = tree.resolve(line.from, 1)
  for (let node: SyntaxNode | null = container; node; node = node.parent) {
    if (node.to < line.from || (node.to === line.from && line.from !== state.doc.length)) continue
    if (VERBATIM_NODES.has(node.name) || node.name === "HTMLBlock") return false
  }
  if (!syntaxTreeAvailable(state, Math.min(state.doc.length, line.to + 1))) {
    // Prove an outer Markdown gap locally when a nested grammar left a hole.
    // A tree length alone is never contiguous coverage or proof of whitespace ownership.
    if (!["Document", "ListItem", "Blockquote"].includes(container.name)) return false
    const before = container.childBefore(line.from), after = container.childAfter(line.to)
    if ((!before && !after) || (before && before.to > line.from) || (after && after.from < line.to)) return false
  }
  return true
}

/** Only top-level prose participates in paragraph merging; image blocks keep their owner. */
export function proseParagraphAt(state: EditorState, pos: number): SyntaxNode | null {
  // A resolved outer Paragraph is the local proof, independent of nested code grammars.
  for (const side of [1, -1] as const) {
    for (let node: SyntaxNode | null = syntaxTree(state).resolveInner(pos, side); node; node = node.parent) {
      if (node.name !== "Paragraph" || node.parent?.name !== "Document") continue
      return figureCandidate(node, state.doc) ? null : node
    }
  }
  return null
}

export function topLevelHeadingAt(state: EditorState, pos: number): boolean {
  for (let node: SyntaxNode | null = syntaxTree(state).resolveInner(pos, -1); node; node = node.parent) {
    if (/^ATXHeading[1-6]$/.test(node.name) && node.parent?.name === "Document") return true
  }
  return false
}
