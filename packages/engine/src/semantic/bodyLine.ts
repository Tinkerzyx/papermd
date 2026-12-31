import type { EditorState } from "@codemirror/state"
import type { SyntaxNode } from "@lezer/common"

/** A manually separated body line can contain only one or more inline math nodes. */
export function isMathOnlyBodyLine(node: SyntaxNode, state: EditorState, lineStart: number, lineEnd: number): boolean {
  let pos = lineStart
  let hasMath = false
  for (let child = node.childAfter(lineStart); child && child.from < lineEnd; child = child.nextSibling) {
    if (child.from < pos || child.to > lineEnd || child.name !== "InlineMath" || state.sliceDoc(pos, child.from).trim()) return false
    pos = child.to
    hasMath = true
  }
  return hasMath && !state.sliceDoc(Math.min(pos, lineEnd), lineEnd).trim()
}
