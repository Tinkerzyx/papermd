import { GridParagraph, paragraphSnapsToGrid } from "./lineGrid"
import { DocumentGridType, AlignmentType, Bookmark, BorderStyle, Document, Footer, Header, ImageRun, PageNumber, Packer, Paragraph, Table, TableCell, TableRow, Tab, TabStopType, TextRun, WidthType, type ParagraphChild, type IParagraphOptions } from 'docx'
import { pageBoxTenthMm, pageBreakLevels } from '../printSetup'
import { inlineContent, numberFields, wordMath } from './inline'
import { spaceKindStyle, twips, wordNumbering, wordStyles } from './styles'
import { WordExportError, type WordAsset, type WordBlock, type WordDocumentModel, type WordParagraph, type WordTarget } from './model'

/** The worker only receives immutable data; all editing state and asset authority stay outside. */
export async function writeWordDocument(model: WordDocumentModel, assets: readonly WordAsset[]): Promise<Uint8Array> {
  const box = pageBoxTenthMm(model.page), mm = (value: number) => Math.round(value * 1440 / 25.4)
  // docx swaps width and height for landscape. Give it the unrotated paper
  // and use the oriented box only for the actual text and image layout.
  const paper = pageBoxTenthMm({ paper: model.page.paper, orientation: 'portrait' })
  const breakLevels = pageBreakLevels(model.page.headingPageBreak)
  const contentWidth = (box.widthTenthMm / 10 - model.page.marginLeftMm - model.page.marginRightMm) * 72 / 25.4
  const elements: (Paragraph | Table)[] = []
  const optionsByParagraph = new Map<Paragraph, IParagraphOptions & { gridSnap?: boolean }>()
  const makeParagraph = (options: IParagraphOptions & { gridSnap?: boolean }) => {
    const { gridSnap, ...layout } = options
    const result = new GridParagraph(layout, gridSnap ?? false)
    optionsByParagraph.set(result, options)
    return result
  }
  let carry = 0
  const edge = (block: WordBlock) => block.kind === 'paragraph' && block.inlineMathOnly ? model.typography.inlineFormulaSpace
    : model.typography.spaces[block.kind === 'paragraph' ? block.space : block.kind]
  const number = (target: WordTarget): ParagraphChild[] => [new Bookmark({ id: target.bookmark, children: numberFields(target, model.chapterDepth) })]
  const caption = (target: WordTarget, content: ParagraphChild[]) => {
    const affix = (text: string) => text.split('WORD_NUMBER').flatMap((part, i) => i ? [...number(target), new TextRun(part)] : [new TextRun(part)])
    return [...affix(target.prefix), ...content, ...affix(target.suffix)]
  }
  const paragraph = (block: WordParagraph, before: number) => {
    const children = inlineContent(block.content, model, assets, block.line, block.review ? { color: '8B0000' } : {})
    const options: IParagraphOptions = { style: block.code ? 'CodeText' : spaceKindStyle(block.space),
      children: block.target ? caption(block.target, children) : children,
      spacing: { before: twips(before), after: 0 }, contextualSpacing: false,
      pageBreakBefore: block.pageBreak || (elements.length > 0 && !!block.heading && breakLevels.includes(block.heading.level)),
      numbering: block.heading?.number ? { reference: 'OMDChapters', level: block.heading.level - 1 }
        : block.list ? { reference: block.list.reference, level: Math.min(8, block.list.level) } : undefined,
      indent: block.quoteDepth ? { left: twips(block.quoteDepth * model.typography.fontSizePt) }
        : block.heading && model.typography.headings ? { firstLineChars: model.typography.headings[`h${block.heading.level}` as keyof NonNullable<typeof model.typography.headings>].indentChars * 100 } : undefined,
      keepNext: block.space === 'tableCaption' || !!block.heading,
    }
    return makeParagraph({ ...options, gridSnap: paragraphSnapsToGrid(model, block) })
  }
  for (const block of model.blocks) {
    const space = edge(block), before = carry + space.before
    carry = space.after
    if (block.kind === 'paragraph') elements.push(paragraph(block, before))
    if (block.kind === 'image') {
      const asset = assets.find(a => a.src === block.src)
      if (!asset) throw new WordExportError(block.line, `Image unavailable: ${block.src}`)
      const scale = Math.min(1, contentWidth / asset.widthPt)
      elements.push(makeParagraph({ alignment: AlignmentType.CENTER, spacing: { before: twips(before), after: 0 }, keepNext: true,
        children: [new ImageRun({ type: asset.type, data: asset.data, transformation: { width: asset.widthPt * scale * 96 / 72, height: asset.heightPt * scale * 96 / 72 }, altText: { title: block.alt, description: block.alt, name: block.alt } })] }))
    }
    if (block.kind === 'formula') {
      elements.push(makeParagraph({ style: 'Formula', spacing: { before: twips(before), after: 0 }, tabStops: [
        { type: TabStopType.CENTER, position: twips(contentWidth / 2) }, { type: TabStopType.RIGHT, position: twips(contentWidth) },
      ], children: [new TextRun({ children: [new Tab()] }), wordMath(block.tex, block.line), ...(block.target ? [new TextRun({ children: [new Tab(), '('] }), ...number(block.target), new TextRun(')')] : [])] }))
    }
    if (block.kind === 'table') {
      const previous = elements[elements.length - 1]
      if (previous instanceof Paragraph && before) {
        const saved = optionsByParagraph.get(previous)
        if (!saved) throw new Error('Missing paragraph layout')
        elements[elements.length - 1] = makeParagraph({ ...saved, spacing: { ...saved.spacing, after: twips(before) } })
      } else if (before) {
        // Word requires a paragraph anchor to express space before a leading table.
        elements.push(makeParagraph({ style: 'Normal', children: [], spacing: { line: 1, before: twips(before), after: 0 } }))
      }
      // Cell padding is independent of the table's outside spacing.
      const rows = block.rows.map((row, rowIndex) => new TableRow({ tableHeader: row.length > 0 && row.every(c => c.header),
        children: row.map(cell => new TableCell({ columnSpan: cell.columnSpan, rowSpan: cell.rowSpan,
          margins: { top: twips(4.5), bottom: twips(4.5), left: twips(6), right: twips(6) },
          borders: rowIndex === 0 && block.rows.length > 1 ? { bottom: tableRule(TABLE_HEADER_RULE_PT) } : undefined,
          children: [new GridParagraph({ style: 'TableText', alignment: model.typography.objects?.tableText.documentAlignment === false ? undefined
              : cell.align ?? (model.typography.objects && cell.header ? AlignmentType.CENTER : AlignmentType.LEFT), keepNext: cell.header,
            children: inlineContent(cell.content, model, assets, block.line, { bold: cell.header }) }, false)],
        })) }))
      elements.push(new Table({ rows, width: { size: 100, type: WidthType.PERCENTAGE }, borders: {
        top: tableRule(TABLE_OUTER_RULE_PT), bottom: tableRule(TABLE_OUTER_RULE_PT),
        left: { style: BorderStyle.NIL }, right: { style: BorderStyle.NIL },
        insideHorizontal: { style: BorderStyle.NIL }, insideVertical: { style: BorderStyle.NIL },
      } }))
    }
  }
  const last = elements[elements.length - 1]
  if (carry && last instanceof Paragraph) {
    const saved = optionsByParagraph.get(last)
    if (!saved) throw new Error('Missing paragraph layout')
    elements[elements.length - 1] = makeParagraph({ ...saved, spacing: { ...saved.spacing, after: twips(carry) } })
  }
  const { page, typography } = model
  // Place the running lines inside the corresponding margins. The fixed docx
  // default (12.5 mm) can otherwise move body text on small-margin pages.
  const runningMargins = page.headerFooter ? {
    header: mm(page.marginTopMm / 3),
    footer: mm(page.marginBottomMm / 3),
  } : {}
  const runningLine = { before: 0, after: 0, line: 240 }
  const doc = new Document({
    title: page.headerTitle, creator: 'PaperMd', description: 'Editable Markdown export',
    styles: { paragraphStyles: wordStyles(model) }, numbering: wordNumbering(model), features: { updateFields: true },
    sections: [{
      properties: {
        grid: typography.lineGrid?.enabled
          ? { type: DocumentGridType.LINES, linePitch: twips(typography.lineGrid.pitchPt) }
          : { type: DocumentGridType.DEFAULT, linePitch: 0 },
        page: {
          size: { width: mm(paper.widthTenthMm / 10), height: mm(paper.heightTenthMm / 10), orientation: page.orientation },
          margin: {
            top: mm(page.marginTopMm), right: mm(page.marginRightMm),
            bottom: mm(page.marginBottomMm), left: mm(page.marginLeftMm), ...runningMargins,
          },
        },
      },
      headers: page.headerFooter ? { default: new Header({ children: [
        new GridParagraph({ spacing: runningLine, children: [new TextRun({ text: page.headerTitle, size: '10pt' })] }, false),
      ] }) } : undefined,
      footers: page.headerFooter ? { default: new Footer({ children: [
        new GridParagraph({ spacing: runningLine, alignment: AlignmentType.CENTER,
          children: [new TextRun({ children: [PageNumber.CURRENT], size: '10pt' })] }, false),
      ] }) } : undefined,
      children: elements,
    }],
  })
  return new Uint8Array(await Packer.toArrayBuffer(doc))
}

const TABLE_OUTER_RULE_PT = 1
const TABLE_HEADER_RULE_PT = 0.5
const BORDER_EIGHTHS_PER_POINT = 8
function tableRule(points: number) { return { style: BorderStyle.SINGLE, color: '000000', size: points * BORDER_EIGHTHS_PER_POINT } }
