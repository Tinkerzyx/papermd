import { OnOffElement, Paragraph, ParagraphProperties, type IParagraphOptions } from 'docx'
import type { WordDocumentModel, WordParagraph } from './model'

/** docx exposes run snapToGrid, but paragraph snap needs its own pPr element. */
export class GridParagraph extends Paragraph {
  constructor(options: IParagraphOptions, snap: boolean) {
    super(options)
    const properties = this.root.find(item => item instanceof ParagraphProperties)
    if (!(properties instanceof ParagraphProperties)) throw new Error('Missing Word paragraph properties')
    properties.push(new OnOffElement('w:snapToGrid', snap))
  }
}

export function paragraphSnapsToGrid(model: WordDocumentModel, block: WordParagraph): boolean {
  const grid = model.typography.lineGrid
  if (!grid?.enabled || block.code || block.inlineMathOnly) return false
  if (block.heading) {
    const level = `h${block.heading.level}` as keyof typeof grid.headings
    return grid.headings[level] === true && model.typography.headings?.[level].lineSpacing.kind !== 'exact'
  }
  return block.space === 'body' && grid.body && model.typography.bodyParagraph?.lineSpacing.kind !== 'exact'
}
