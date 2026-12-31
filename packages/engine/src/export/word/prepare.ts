import type { EditorState } from '@codemirror/state'
import type { SyntaxNode } from '@lezer/common'
import { parseCell, type CellNode } from '../../parse/cell'
import { tableDataFromNode } from '../../tables/model'
import { parseComplexTableBlock, type ComplexTableInline } from '../../parse/complexTable'
import { isEffectiveHeading, headingAttributes } from '../../semantic/heading'
import { isMathOnlyBodyLine } from '../../semantic/bodyLine'
import { figureCandidate } from '../../figures/model'
import { imageParts } from '../../semantic/image'
import { createTableNumbering, tableCaptionAffixes, tableNumberingOptions } from '../../tables/numbering'
import { mathCommands } from '../../math/model'
import { prepareExportDocument } from '../exportDoc'
import { isExplicitPageBreakHtml, type PrintSetup } from '../printSetup'
import { safeExportImageSrc } from '../sanitize'
import { WordExportError, type WordBlock, type WordCell, type WordDocumentModel, type WordParagraph, type WordTarget, type WordTypography } from './model'

/** Snapshot semantics once; neither viewport widgets nor another Markdown dialect participate. */
export async function prepareWordDocument(state: EditorState, typography: WordTypography, page: PrintSetup, signal?: AbortSignal): Promise<WordDocumentModel> {
  signal?.throwIfAborted()
  const ctx = prepareExportDocument(state)
  const tree = ctx.topNode.tree
  if (!tree) throw new Error('Export syntax tree unavailable')
  const snapshot = ctx.equations
  const tableOptions = { ...tableNumberingOptions(tree, state.doc), chapters: true }
  const figureOptions = { ...tableNumberingOptions(tree, state.doc, 'figure'), chapters: true }
  const depth = tableOptions.depth
  const headings: SyntaxNode[] = []
  for (let n = ctx.topNode.firstChild; n; n = n.nextSibling) if (isEffectiveHeading(n)) headings.push(n)
  const numberedChapters = headings.some(n => Number(n.name.slice(-1)) <= depth)
  const counters = {
    Table: createTableNumbering({ ...tableOptions, chapters: numberedChapters }, state.doc),
    Figure: createTableNumbering({ ...figureOptions, chapters: numberedChapters }, state.doc),
    Equation: createTableNumbering({ ...tableOptions, chapters: numberedChapters }, state.doc),
  }
  const starts = Array<number>(6).fill(1), seenLevels = new Set<number>()
  const targets: Record<string, WordTarget> = Object.create(null)
  const objects = new Map<number, WordTarget>(), headingNumbers = new Map<number, string>()
  const duplicate = new Set([...snapshot.duplicates, ...(snapshot.tables?.duplicates ?? []), ...(snapshot.figures?.duplicates ?? [])])
  const warnings: string[] = []
  const figureByFrom = new Map(snapshot.figures?.figures.map(f => [f.from, f]))
  const tableByFrom = new Map(snapshot.tables?.tables.map(t => [t.from, t]))
  const equationByFrom = new Map(snapshot.equations.map(e => [e.from, e]))
  let objectId = 0
  const register = (node: SyntaxNode, kind: WordTarget['kind'], labels: readonly string[]) => {
    const number = counters[kind].next(), parts = number.split('.')
    const options = kind === 'Figure' ? figureOptions : tableOptions
    const affix = kind === 'Equation' ? { captionPrefix: '', captionSuffix: '' } : tableCaptionAffixes('WORD_NUMBER', options)
    const target: WordTarget = { bookmark: `OMD_${kind}_${++objectId}`, kind, number, ordinal: Number(parts[parts.length - 1]),
      chapter: numberedChapters ? parts.slice(0, -1).join('.') : '',
      prefix: affix.captionPrefix, suffix: affix.captionSuffix,
      referencePrefix: kind === 'Equation' ? '' : options.referencePrefix }
    objects.set(node.from, target)
    for (const label of labels) {
      if (duplicate.has(label)) throw new WordExportError(state.doc.lineAt(node.from).number, `Duplicate label: ${label}`)
      targets[label] = target
    }
  }
  for (let n = ctx.topNode.firstChild; n; n = n.nextSibling) {
    signal?.throwIfAborted()
    if (isEffectiveHeading(n)) {
      for (const c of Object.values(counters)) c.heading(n)
      const level = Number(n.name.slice(-1))
      if (level <= depth && !/(?:^|\s)(?:\.unnumbered|unnumbered)(?:\s|$)/.test(headingAttributes(n, state.doc)?.text ?? "")) {
        const chapter = counters.Table.currentChapter().split('.').slice(0, level)
        headingNumbers.set(n.from, chapter.join('.'))
        for (let i = 0; i < chapter.length; i++) if (!seenLevels.has(i)) { starts[i] = Number(chapter[i]) || 1; seenLevels.add(i) }
      }
    }
    const fig = figureByFrom.get(n.from), table = tableByFrom.get(n.from), eq = equationByFrom.get(n.from)
    if (fig) register(n, 'Figure', fig.label ? [fig.label] : [])
    if (table) register(n, 'Table', table.label ? [table.label] : [])
    if (eq && eq.number !== null) register(n, 'Equation', eq.labels)
  }
  const line = (n: SyntaxNode) => state.doc.lineAt(n.from).number
  const source = (n: SyntaxNode) => state.sliceDoc(n.from, n.to)
  const inline = (text: string, pipeEscapes: 'markdown' | 'gfm-table' = 'markdown') => parseCell(text, { resolveReference: ctx.refs.resolveReference, pipeEscapes })
  const blocks: WordBlock[] = []
  const captions = new Set(snapshot.tables?.tables.flatMap(t => t.caption ? [t.caption.from] : []))
  const reviewed = (from: number, to: number) => snapshot.additions?.some(a => a.from <= from && a.to >= to) ?? false
  const cleanedSlice = (from: number, to: number) => {
    let result = '', cursor = from
    const marks = (snapshot.additions ?? []).filter(a => a.from < from || a.to > to).flatMap(a => [{ from: a.from, to: a.from + 3 }, { from: a.to - 3, to: a.to }]).sort((a, b) => a.from - b.from)
    for (const m of marks) if (m.to > from && m.from < to) { result += state.sliceDoc(cursor, Math.max(cursor, m.from)); cursor = Math.min(to, m.to) }
    return result + state.sliceDoc(cursor, to)
  }
  const paragraph = (content: readonly CellNode[], n: SyntaxNode, extra: Partial<WordParagraph> = {}): WordParagraph => ({ kind: 'paragraph', space: 'body', content, line: line(n), review: reviewed(n.from, n.to), ...extra })
  const walk = (n: SyntaxNode, nesting: { list?: WordParagraph['list']; quoteDepth?: number } = {}) => {
    const figure = figureByFrom.get(n.from), table = tableByFrom.get(n.from)
    if (figure) {
      blocks.push({ kind: 'image', src: figure.src, alt: figure.caption.title, line: line(n) })
      blocks.push(paragraph(inline(state.sliceDoc(figure.caption.titleFrom, figure.caption.titleTo)), n, { space: 'figureCaption', target: objects.get(n.from) }))
      return
    }
    if (captions.has(n.from)) return
    if (table?.caption && table.caption.from < n.from) blocks.push(paragraph(inline(state.sliceDoc(table.caption.titleFrom, table.caption.titleTo)), n, { space: 'tableCaption', target: objects.get(n.from) }))
    if (n.name === 'FrontMatter' || n.name === 'LinkReference') return
    if (isEffectiveHeading(n)) {
      const level = Number(n.name.slice(-1)), mark = n.getChild('HeaderMark')
      const from = n.name.startsWith('ATX') ? mark?.to ?? n.from : n.from
      const to = headingAttributes(n, state.doc)?.from ?? (n.name.startsWith('Setext') ? mark?.from ?? n.to : n.to)
      let text = state.sliceDoc(from, to).trim().replace(/[ \t]+#+[ \t]*$/, '')
      const number = headingNumbers.get(n.from) ?? null
      if (number) text = text.replace(/^\d+(?:\.\d+)*(?=[\s、．.]|$)[\s、．.]*/, '')
      blocks.push(paragraph(inline(text), n, { space: `h${level}` as WordParagraph['space'], heading: { level, number } }))
      return
    }
    if (n.name === 'MathBlock') {
      const eq = equationByFrom.get(n.from)
      if (!eq) throw new WordExportError(line(n), 'Incomplete formula')
      let tex = eq.tex
      for (const command of mathCommands(tex).reverse()) if (['tag', 'tag*', 'label', 'notag', 'nonumber'].includes(command.name)) tex = tex.slice(0, command.from) + tex.slice(command.to)
      tex = tex.replace(/\\begin\{(?:equation|equation\*)\}([\s\S]*)\\end\{(?:equation|equation\*)\}/, '$1')
      blocks.push({ kind: 'formula', tex: tex.trim(), target: objects.get(n.from), line: line(n), review: reviewed(n.from, n.to) })
      return
    }
    if (n.name === 'Table') {
      const data = tableDataFromNode(n, state)
      if (!data) throw new WordExportError(line(n), 'Invalid table')
      const rows = [data.header, ...data.rows].map((row, index) => row.cells.map((cell, col): WordCell => ({
        content: inline(cell?.source ?? '', 'gfm-table'), header: index === 0, columnSpan: 1, rowSpan: 1, align: data.aligns[col] || null,
      })))
      blocks.push({ kind: 'table', rows, line: line(n) })
    } else if (n.name === 'HTMLBlock') {
      if (isExplicitPageBreakHtml(source(n))) blocks.push(paragraph([], n, { pageBreak: true }))
      else {
        const complex = parseComplexTableBlock(source(n))
        if (complex) blocks.push({ kind: 'table', line: line(n), rows: complex.rows.map(row => row.map(cell => ({ ...cell, columnSpan: cell.colSpan, content: complexInline(cell.children) }))) })
        else blocks.push(paragraph([{ type: 'text', text: source(n) }], n))
      }
    } else if (n.name === 'Paragraph') {
      const candidate = figureCandidate(n, state.doc)
      const image = candidate && imageParts(candidate.image, ctx.refs)
      if (image) {
        blocks.push({ kind: 'image', src: image.src, alt: image.alt, line: line(n) })
        return
      }
      for (let pos = n.from; pos < n.to;) {
        const end = Math.min(n.to, state.doc.lineAt(pos).to)
        const text = cleanedSlice(pos, end)
        const inlineMathOnly = isMathOnlyBodyLine(n, state, pos, end)
        if (text.trim()) blocks.push(paragraph(inline(text), n, { ...nesting, space: inlineMathOnly ? 'formula' : 'body', inlineMathOnly,
          review: reviewed(pos, end), line: state.doc.lineAt(pos).number }))
        pos = end + 1
      }
    } else if (n.name === 'FencedCode' || n.name === 'CodeBlock') {
      const code = n.getChildren('CodeText').map(c => source(c)).join('')
      blocks.push(paragraph([{ type: 'code', text: code || (n.name === 'CodeBlock' ? source(n) : '') }], n, { code: true }))
    } else if (n.name === 'BulletList' || n.name === 'OrderedList') {
      const first = n.getChild('ListItem')?.getChild('ListMark')
      const start = first ? Number.parseInt(source(first), 10) || 1 : 1
      const list = { level: (nesting.list?.level ?? -1) + 1, ordered: n.name === 'OrderedList', start, reference: `list_${n.from}` }
      for (let child = n.firstChild; child; child = child.nextSibling) walk(child, { ...nesting, list })
    } else if (n.name === 'HorizontalRule') blocks.push(paragraph([{ type: 'hr' }], n))
    else if (n.name === 'FootnoteDefinition') blocks.push(paragraph(inline(source(n)), n))
    else for (let child = n.firstChild; child; child = child.nextSibling) walk(child, { ...nesting, quoteDepth: n.name === 'Blockquote' ? (nesting.quoteDepth ?? 0) + 1 : nesting.quoteDepth })
    if (table && !table.caption) blocks.push(paragraph([], n, { space: 'tableCaption', target: objects.get(n.from) }))
    if (table?.caption && table.caption.from > n.from) blocks.push(paragraph(inline(state.sliceDoc(table.caption.titleFrom, table.caption.titleTo)), n, { space: 'tableCaption', target: objects.get(n.from) }))
  }
  for (let n = ctx.topNode.firstChild; n; n = n.nextSibling) {
    signal?.throwIfAborted()
    walk(n)
    await new Promise<void>(resolve => setTimeout(resolve, 0))
  }
  const validateImage = (src: string, line: number) => {
    if (safeExportImageSrc(src) === null) throw new WordExportError(line, `Unsupported image URL: ${src}`)
  }
  const validateInlineImages = (nodes: readonly CellNode[], line: number) => {
    for (const node of nodes) if (node.type === 'image') validateImage(node.src, line)
    else if ('children' in node) validateInlineImages(node.children, line)
  }
  for (const block of blocks) {
    if (block.kind === 'image') validateImage(block.src, block.line)
    if (block.kind === 'paragraph') validateInlineImages(block.content, block.line)
    if (block.kind === 'table') for (const row of block.rows) for (const cell of row) validateInlineImages(cell.content, block.line)
  }
  return { blocks, targets, typography, page, chapterDepth: depth, headingStarts: starts, numberedChapters, footnotes: {}, warnings }
}

function complexInline(nodes: readonly ComplexTableInline[]): CellNode[] {
  return nodes.map((n): CellNode => {
    if (n.type === 'text' || n.type === 'code') return { type: n.type, text: n.value }
    if (n.type === 'break') return { type: 'br' }
    if (n.type === 'image') return n
    const types = { strong: 'strong', emphasis: 'em', strike: 'del', underline: 'underline', highlight: 'mark', kbd: 'kbd', subscript: 'sub', superscript: 'sup', link: 'link' } as const
    return n.type === 'link' ? { ...n, children: complexInline(n.children) } : { type: types[n.type], children: complexInline(n.children) }
  })
}
