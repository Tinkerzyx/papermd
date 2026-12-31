import type { BlockContext, Element, LeafBlock, MarkdownConfig } from '@lezer/markdown'
import { figureLineSuffix } from '../semantic/imageLine'

/** Split only completed top-level paragraphs, preserving multiline inline ownership. */
export const StandaloneImages: MarkdownConfig = {
  parseBlock: [{
    name: 'StandaloneImages',
    leaf(cx) {
      if (cx.parentType().name !== 'Document') return null
      return { nextLine() { return false }, finish: splitImageLines }
    },
  }],
}

function splitImageLines(cx: BlockContext, leaf: LeafBlock): boolean {
  const text = leaf.content
  if (!/(?:^|\n)[ \t]*!\[/.test(text)) return false
  const inline = cx.parser.parseInline(text, leaf.start)
  const figures: { from: number; to: number }[] = []
  for (const element of inline) {
    if (cx.parser.nodeSet.types[element.type].name !== 'Image') continue
    const from = element.from - leaf.start, to = element.to - leaf.start
    const lineFrom = text.lastIndexOf('\n', from - 1) + 1
    const nextLine = text.indexOf('\n', to)
    const lineTo = nextLine < 0 ? text.length : nextLine
    if (text.slice(lineFrom, from).trim() || text.slice(from, to).includes('\n')) continue
    if (!figureLineSuffix(text.slice(to, lineTo))) continue
    figures.push({ from: leaf.start + lineFrom, to: leaf.start + lineTo })
  }
  if (!figures.length) return false
  // Every retained inline node lies within a segment: a multiline code/emphasis
  // wrapper cannot expose its nested image as a top-level candidate above.
  let inlineIndex = 0
  const paragraph = (from: number, to: number) => {
    if (from >= to) return
    const children: Element[] = []
    while (inlineIndex < inline.length && inline[inlineIndex].from < to) {
      const element = inline[inlineIndex++]
      if (element.from >= from && element.to <= to) children.push(element)
    }
    cx.addLeafElement(leaf, cx.elt('Paragraph', from, to, children))
  }
  let from = leaf.start
  for (const figure of figures) {
    paragraph(from, figure.from > from ? figure.from - 1 : from)
    paragraph(figure.from, figure.to)
    from = figure.to + 1
  }
  paragraph(from, leaf.start + text.length)
  return true
}
