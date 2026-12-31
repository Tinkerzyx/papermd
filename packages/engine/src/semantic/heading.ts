import type { SyntaxNode } from "@lezer/common"
import { visibleInlineText } from "./inlineText"
import type { MarkdownReferenceContext, MarkdownSlice } from "./references"

/**
 * Minimum underline length (`--` or `==`) required before a `SetextHeading`
 * projects as an H1/H2 across live preview, outline, format commands, and
 * export. CommonMark allows a single `-` or `=`, which turns the preceding
 * paragraph into an H2/H1 on the very first keystroke of typing `- item` or
 * `---`. We cannot replace `DefaultLeafBlocks.SetextHeading` in `@lezer/markdown`
 * directly because its `isHorizontalRule` checks that parser reference by
 * identity; gating Setext semantics here preserves `Title\n---` while keeping
 * transient single-character `-` / `=` lines as plain paragraph text.
 */
export const MIN_SETEXT_UNDERLINE_CHARS = 2

const HEADING_LINE_BREAK_RE = /[ \t]*\r?\n[ \t]*/g

export function isEffectiveSetextHeading(node: SyntaxNode): boolean {
  if (node.name !== "SetextHeading1" && node.name !== "SetextHeading2") return false
  for (let child = node.firstChild; child; child = child.nextSibling) {
    if (child.name === "HeaderMark") {
      return child.to - child.from >= MIN_SETEXT_UNDERLINE_CHARS
    }
  }
  return false
}

export function isEffectiveHeading(node: SyntaxNode): boolean {
  if (node.name === "SetextHeading1" || node.name === "SetextHeading2") {
    return isEffectiveSetextHeading(node)
  }
  return /^ATXHeading[1-6]$/.test(node.name)
}

export interface HeadingAttributes {
  /** Leading horizontal whitespace belongs to the hidden suffix. */
  readonly from: number
  readonly to: number
  readonly text: string
}

/** Read only a completed metadata suffix owned by a parsed heading. */
export function headingAttributes(node: SyntaxNode, source: MarkdownSlice): HeadingAttributes | null {
  if (!isEffectiveHeading(node)) return null
  let to = node.to
  for (const mark of node.getChildren("HeaderMark")) {
    if (mark.from > node.from) to = Math.min(to, mark.from)
  }
  const raw = source.sliceString(node.from, to)
  const suffix = /[ \t]+\{([^{}\r\n]+)\}[ \t\r\n]*$/.exec(raw)
  if (!suffix) return null
  const text = suffix[1]
  const tokens = /^(?:[#.][^\s{}"'=]+|unnumbered|[A-Za-z][\w-]*=(?:"[^"\r\n]*"|'[^'\r\n]*'|[^\s{}"']+))(?:[ \t]+(?:[#.][^\s{}"'=]+|unnumbered|[A-Za-z][\w-]*=(?:"[^"\r\n]*"|'[^'\r\n]*'|[^\s{}"']+)))*[ \t]*$/
  if (!tokens.test(text)) return null
  const from = node.from + suffix.index
  const open = from + suffix[0].indexOf("{")
  // Code, escaped braces and other inline constructs keep their own visible text.
  const owner = node.resolveInner(open, 1)
  if (owner !== node && (owner.from !== node.from || owner.to !== node.to || owner.name !== node.name)) return null
  return { from, to: node.from + raw.trimEnd().length, text }
}

/**
 * Visible plain text of a heading node, shared by the document outline,
 * anchor navigation, and HTML export heading IDs.
 */
export function headingPlainText(
  node: SyntaxNode,
  source: MarkdownSlice | MarkdownReferenceContext,
): string {
  return visibleInlineText(source, node, node.from, headingAttributes(node, source)?.from ?? node.to)
    .replace(HEADING_LINE_BREAK_RE, " ")
    .trim()
}

export function headingSlug(text: string): string {
  return text
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .trim()
    .replace(/\s+/g, "-")
}
