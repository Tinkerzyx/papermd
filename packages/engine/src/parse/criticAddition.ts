import type { InlineContext, MarkdownConfig } from "@lezer/markdown"
import { CHAR_OPEN_BRACE } from "./chars"
import { isEscaped, skipInlineCode } from "./scan"
import { inlineMathEnd } from "./math"
import { ADDITION_OPEN, REVISION_MARK_LENGTH, scanAdditions, type Addition } from "../review/model"

// One scan per inline context prevents quadratic rescans across sibling additions.
const CONTEXT_ADDITIONS = new WeakMap<InlineContext, ReadonlyMap<number, Addition>>()
function additionsFor(cx: InlineContext): ReadonlyMap<number, Addition> {
  const cached = CONTEXT_ADDITIONS.get(cx)
  if (cached) return cached
  const records = scanAdditions(cx.slice(cx.offset, cx.end), index => {
    const absolute = cx.offset + index
    return Math.max(skipInlineCode(cx, absolute), inlineMathEnd(cx, absolute)) - cx.offset
  })
  const index = new Map(records.map(r => [r.from + cx.offset, { from: r.from + cx.offset, to: r.to + cx.offset }]))
  CONTEXT_ADDITIONS.set(cx, index)
  return index
}

export const CriticAdditions: MarkdownConfig = {
  defineNodes: ["CriticAddition", "CriticAdditionMark", { name: "CriticAdditionBoundary", block: true }],
  parseBlock: [{ name: "CriticAdditionBoundary", before: "FencedCode",
    endLeaf(_cx, line) { return /^[ \t]*(?:\{\+\+|\+\+\})[ \t]*$/.test(line.text.slice(line.pos)) },
    parse(cx, line) {
      const rest = line.text.slice(line.pos)
      const match = /^[ \t]*(\{\+\+|\+\+\})[ \t]*$/.exec(rest)
      if (!match) return false
      const from = cx.lineStart + line.pos + rest.indexOf(match[1])
      cx.addElement(cx.elt("CriticAdditionBoundary", from, from + REVISION_MARK_LENGTH))
      cx.nextLine()
      return true
    },
  }],
  parseInline: [{ name: "CriticAddition", after: "InlineCode", before: "Link", parse(cx, next, pos) {
    if (next !== CHAR_OPEN_BRACE || isEscaped(cx, pos) || cx.slice(pos, pos + REVISION_MARK_LENGTH) !== ADDITION_OPEN) return -1
    const record = additionsFor(cx).get(pos)
    if (!record) return -1
    const to = record.to
    return cx.addElement(cx.elt("CriticAddition", pos, to, [
      cx.elt("CriticAdditionMark", pos, pos + REVISION_MARK_LENGTH),
      ...cx.parser.parseInline(cx.slice(pos + REVISION_MARK_LENGTH, to - REVISION_MARK_LENGTH), pos + REVISION_MARK_LENGTH),
      cx.elt("CriticAdditionMark", to - REVISION_MARK_LENGTH, to),
    ]))
  } }],
}
