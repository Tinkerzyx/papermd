import type { Text } from "@codemirror/state"
import type { Tree } from "@lezer/common"

export const ADDITION_OPEN = "{++"
export const ADDITION_CLOSE = "++}"
export const REVISION_MARK_LENGTH = ADDITION_OPEN.length
export interface Addition { readonly from: number; readonly to: number }
const VERBATIM = new Set(["FencedCode", "CodeBlock", "InlineCode", "InlineMath", "MathBlock", "FrontMatter", "HTMLBlock", "HTMLTag", "URL"])

/** Shared delimiter reader; skipAt supplies literal regions from the Markdown owner. */
export function scanAdditions(source: string, skipAt: (index: number) => number = index => index): Addition[] {
  const stack: number[] = []
  const out: Addition[] = []
  for (let i = 0; i < source.length;) {
    const skipped = skipAt(i)
    if (skipped > i) { i = skipped; continue }
    const opening = source.startsWith(ADDITION_OPEN, i)
    const closing = source.startsWith(ADDITION_CLOSE, i)
    if (!opening && !closing) { i++; continue }
    let escapes = 0
    for (let p = i - 1; p >= 0 && source[p] === "\\"; p--) escapes++
    if (escapes % 2) { i++; continue }
    if (opening) stack.push(i)
    else {
      const from = stack.pop()
      if (from !== undefined) out.push({ from, to: i + REVISION_MARK_LENGTH })
    }
    i += REVISION_MARK_LENGTH
  }
  return out.sort((a, b) => a.from - b.from || b.to - a.to)
}
export function extractAdditions(tree: Tree, doc: Text): Addition[] {
  const ignored: Addition[] = []
  tree.iterate({ enter(node) {
    if (!VERBATIM.has(node.name)) return
    ignored.push({ from: node.from, to: node.to })
    return false
  } })
  let cursor = 0
  return scanAdditions(doc.toString(), index => {
    while (cursor < ignored.length && ignored[cursor].to <= index) cursor++
    const range = ignored[cursor]
    return range && range.from <= index ? range.to : index
  })
}
