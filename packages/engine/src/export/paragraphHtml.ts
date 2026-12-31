import type { EditorState } from "@codemirror/state"
import type { SyntaxNode } from "@lezer/common"
import { figureCandidate } from "../figures/model"
import { isMathOnlyBodyLine } from "../semantic/bodyLine"
import { hardBreakParts } from "../semantic/breaks"

/** Live layout treats each manual body line as a paragraph. Never divide a
 * parsed inline span between two renders, or its contents would appear twice. */
export async function paragraphHtml(
  node: SyntaxNode, state: EditorState, useTypography: boolean,
  render: (from: number, to: number) => Promise<string>,
): Promise<string> {
  if (!useTypography || node.parent?.name !== "Document") return `<p>${await render(node.from, node.to)}</p>`
  const image = figureCandidate(node, state.doc)
  if (image) return `<p class="omd-image-line">${await render(image.image.from, image.image.to)}</p>`

  let html = ""
  let from = node.from
  while (from < node.to) {
    let end = Math.min(state.doc.lineAt(from).to, node.to)
    let to = end
    while (end < node.to) {
      const child = node.childBefore(end + 1)
      if (!child || child.to <= end) break
      const hardBreak = hardBreakParts(child, state.doc)
      if (hardBreak) {
        to = hardBreak.markerFrom
        break
      }
      end = Math.min(state.doc.lineAt(child.to).to, node.to)
      to = end
    }
    if (to > from) {
      const name = isMathOnlyBodyLine(node, state, from, to) ? "omd-standalone-math" : "omd-body"
      html += `<p class="${name}">${await render(from, to)}</p>`
    }
    from = end + 1
  }
  return html
}
