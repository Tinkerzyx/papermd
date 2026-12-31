import type { EditorState } from "@codemirror/state"
import type { SyntaxNode } from "@lezer/common"
import type { EquationSnapshot } from "../math/model"
import { escapeHtml } from "../export/primitives"
import { REVISION_MARK_LENGTH } from "./model"

/** Project only known revision intervals; literal markers in code/math stay untouched. */
export function reviewTextHtml(state: EditorState, from: number, to: number, snapshot: EquationSnapshot): string {
  const additions = (snapshot.additions ?? []).filter(r => r.from < to && r.to > from)
  if (!additions.length) return escapeHtml(state.sliceDoc(from, to))
  const marks = additions.flatMap(r => [[r.from, r.from + REVISION_MARK_LENGTH], [r.to - REVISION_MARK_LENGTH, r.to]])
  const boundaries = new Set([from, to])
  for (const mark of marks) for (const pos of mark) if (pos > from && pos < to) boundaries.add(pos)
  const points = [...boundaries].sort((a, b) => a - b)
  let out = ""
  for (let i = 1; i < points.length; i++) {
    const start = points[i - 1], end = points[i]
    if (marks.some(([a, b]) => start >= a && end <= b)) continue
    const text = escapeHtml(state.sliceDoc(start, end))
    out += additions.some(r => start >= r.from + REVISION_MARK_LENGTH && end <= r.to - REVISION_MARK_LENGTH)
      ? `<span class="omd-review-addition">${text}</span>` : text
  }
  return out
}
export function reviewBlockHtml(node: SyntaxNode, body: string, snapshot: EquationSnapshot): string {
  if (!/^(?:Paragraph|ATXHeading[1-6]|SetextHeading[12]|MathBlock|Table|FencedCode|CodeBlock|HTMLBlock)$/.test(node.name)) return body
  const covered = snapshot.additions?.some(r => node.from >= r.from + REVISION_MARK_LENGTH && node.to <= r.to - REVISION_MARK_LENGTH)
  return covered ? `<div class="omd-review-addition">${body}</div>` : body
}
