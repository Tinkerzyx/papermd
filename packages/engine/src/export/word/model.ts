import type { CellNode } from '../../parse/cell'
import type { PrintSetup } from '../printSetup'

export const WORD_SPACE_KINDS = ['body', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'formula', 'table', 'image', 'tableCaption', 'figureCaption'] as const
export type WordSpaceKind = typeof WORD_SPACE_KINDS[number]
export interface WordTypography {
  readonly lineGrid?: { readonly enabled: boolean; readonly pitchPt: number; readonly body: boolean; readonly headings: Readonly<Record<`h${1 | 2 | 3 | 4 | 5 | 6}`, boolean>> }
  readonly bodyParagraph?: {
    readonly alignment: 'left' | 'center' | 'right' | 'justify' | 'distribute'
    readonly lineSpacing: { readonly kind: 'single' | 'oneAndHalf' | 'double' } | { readonly kind: 'multiple'; readonly value: number } | { readonly kind: 'atLeast' | 'exact'; readonly pt: number }
  }
  readonly headings?: Readonly<Record<`h${1 | 2 | 3 | 4 | 5 | 6}`, {
    readonly fontSizePt: number
    readonly chineseFont: string
    readonly westernFont: string
    readonly alignment: NonNullable<WordTypography['bodyParagraph']>['alignment']
    readonly lineSpacing: NonNullable<WordTypography['bodyParagraph']>['lineSpacing']
    readonly indentChars: number
  }>>
  readonly objects?: Readonly<Record<'tableText' | 'tableCaption' | 'figureCaption', NonNullable<WordTypography['headings']>['h1'] & {
    readonly beforePt: number
    readonly afterPt: number
    readonly documentAlignment: boolean
  }>>
  readonly fontSizePt: number
  readonly chineseFont: string
  readonly westernFont: string
  readonly headingFont: string
  readonly paragraphIndentChars: number
  readonly lineHeight: number
  readonly spaces: Readonly<Record<WordSpaceKind, { readonly before: number; readonly after: number }>>
  readonly inlineFormulaSpace: { readonly before: number; readonly after: number }
}
export interface WordTarget {
  readonly bookmark: string
  readonly kind: 'Figure' | 'Table' | 'Equation'
  readonly number: string
  readonly ordinal: number
  readonly chapter: string
  readonly prefix: string
  readonly suffix: string
  readonly referencePrefix: string
}
export interface WordParagraph {
  readonly kind: 'paragraph'
  readonly space: WordSpaceKind
  readonly content: readonly CellNode[]
  readonly line: number
  readonly review?: boolean
  readonly heading?: { readonly level: number; readonly number: string | null }
  readonly list?: { readonly level: number; readonly ordered: boolean; readonly start: number; readonly reference: string }
  readonly quoteDepth?: number
  readonly target?: WordTarget
  readonly code?: boolean
  readonly pageBreak?: boolean
  readonly inlineMathOnly?: boolean
}
export interface WordCell {
  readonly content: readonly CellNode[]
  readonly header: boolean
  readonly columnSpan: number
  readonly rowSpan: number
  readonly align: 'left' | 'center' | 'right' | null
}
export interface WordTable {
  readonly kind: 'table'
  readonly rows: readonly (readonly WordCell[])[]
  readonly line: number
}
export interface WordFormula { readonly kind: 'formula'; readonly tex: string; readonly target?: WordTarget; readonly line: number; readonly review: boolean }
export interface WordImage { readonly kind: 'image'; readonly src: string; readonly alt: string; readonly line: number }
export type WordBlock = WordParagraph | WordTable | WordFormula | WordImage
export interface WordDocumentModel {
  readonly blocks: readonly WordBlock[]
  readonly targets: Readonly<Record<string, WordTarget>>
  readonly typography: WordTypography
  readonly page: PrintSetup
  readonly chapterDepth: number
  readonly headingStarts: readonly number[]
  readonly numberedChapters: boolean
  readonly footnotes: Readonly<Record<string, readonly WordParagraph[]>>
  readonly warnings: readonly string[]
}
export interface WordAsset {
  readonly src: string
  readonly type: 'png' | 'jpg' | 'gif' | 'bmp'
  readonly data: Uint8Array
  readonly widthPt: number
  readonly heightPt: number
}
export class WordExportError extends Error {
  constructor(readonly line: number, detail: string) { super(`Line ${line}: ${detail}`); this.name = 'WordExportError' }
}
