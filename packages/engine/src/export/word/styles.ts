import { AlignmentType, LineRuleType, LevelFormat, LevelSuffix, type IParagraphStyleOptions, type INumberingOptions } from 'docx'
import type { WordDocumentModel, WordSpaceKind } from './model'

export const POINTS_TO_TWIPS = 20
const HEADING_SCALE = [1.8, 1.5, 1.25, 1.125, 1, 0.875]
export const twips = (pt: number) => Math.round(pt * POINTS_TO_TWIPS)

export function wordStyles(model: WordDocumentModel): IParagraphStyleOptions[] {
  const t = model.typography
  const font = { ascii: t.westernFont, hAnsi: t.westernFont, eastAsia: t.chineseFont, cs: t.westernFont }
  const paragraphStyles: IParagraphStyleOptions[] = [
    { id: 'Normal', name: 'Normal', run: { font, size: `${t.fontSizePt}pt`, color: '000000' }, paragraph: { spacing: { before: 0, after: 0, line: Math.round(t.lineHeight * 240) }, contextualSpacing: false } },
    { id: 'BodyText', name: 'Body Text', basedOn: 'Normal', next: 'BodyText', paragraph: { indent: { firstLineChars: t.paragraphIndentChars * 100 }, ...paragraphProperties(t.bodyParagraph) } },
    { id: 'Caption', name: 'Caption', basedOn: 'Normal', next: 'BodyText', paragraph: { alignment: AlignmentType.CENTER } },
    { id: 'TableCaption', name: 'Table Caption', basedOn: 'Caption', next: 'BodyText' },
    { id: 'FigureCaption', name: 'Figure Caption', basedOn: 'Caption', next: 'BodyText' },
    { id: 'Formula', name: 'Formula', basedOn: 'Normal', paragraph: { indent: { firstLine: 0 }, keepLines: true } },
    { id: 'TableText', name: 'Table Text', basedOn: 'Normal', run: { size: `${t.fontSizePt * 0.93}pt` }, paragraph: { indent: { firstLine: 0 }, spacing: { before: 0, after: 0, line: 384 } } },
    { id: 'CodeText', name: 'Code Text', basedOn: 'Normal', run: { font: 'Menlo' }, paragraph: { indent: { firstLine: 0 } } },
  ]
  if (t.objects) {
    for (const [kind, id] of [['tableText', 'TableText'], ['tableCaption', 'TableCaption'], ['figureCaption', 'FigureCaption']] as const) {
      const value = t.objects[kind]
      const layout = paragraphProperties(value)
      const style = paragraphStyles.find(item => item.id === id)
      if (!style) throw new Error(`Missing object paragraph style: ${id}`)
      const index = paragraphStyles.indexOf(style)
      paragraphStyles[index] = { ...style, run: { font: { ascii: value.westernFont, hAnsi: value.westernFont, eastAsia: value.chineseFont, cs: value.westernFont }, size: `${value.fontSizePt}pt` },
        paragraph: { ...layout, indent: { firstLineChars: value.indentChars * 100 },
          spacing: { ...layout.spacing, before: twips(value.beforePt), after: twips(value.afterPt) }, contextualSpacing: false } }
    }
  }
  HEADING_SCALE.forEach((scale, i) => {
    const heading = t.headings?.[`h${i + 1}` as keyof NonNullable<typeof t.headings>]
    paragraphStyles.push({
      id: `Heading${i + 1}`, name: `heading ${i + 1}`, basedOn: 'Normal', next: 'BodyText', quickFormat: true,
      run: { font: heading ? { ascii: heading.westernFont, hAnsi: heading.westernFont, eastAsia: heading.chineseFont, cs: heading.westernFont } : t.headingFont,
        size: `${heading?.fontSizePt ?? t.fontSizePt * scale}pt`, bold: true, color: i === 5 ? '6B7280' : '000000' },
      paragraph: { outlineLevel: i, keepNext: true, keepLines: true,
        indent: heading ? { firstLineChars: heading.indentChars * 100 } : { firstLine: 0 }, ...paragraphProperties(heading) },
    })
  })
  return paragraphStyles
}

export function wordNumbering(model: WordDocumentModel): INumberingOptions {
  const definitions: { reference: string; levels: import('docx').ILevelsOptions[] }[] = [{ reference: 'OMDChapters', levels: Array.from({ length: 6 }, (_, level) => ({ level, format: LevelFormat.DECIMAL,
    text: Array.from({ length: level + 1 }, (_, i) => `%${i + 1}`).join('.'), start: model.headingStarts[level], suffix: LevelSuffix.SPACE,
    style: { paragraph: { indent: model.typography.headings
      ? { left: 0, firstLineChars: model.typography.headings[`h${level + 1}` as keyof NonNullable<typeof model.typography.headings>].indentChars * 100 }
      : { left: 0, hanging: 0 } } } })) }]
  const seen = new Set<string>()
  for (const block of model.blocks) if (block.kind === 'paragraph' && block.list && !seen.has(block.list.reference)) {
    seen.add(block.list.reference)
    definitions.push({ reference: block.list.reference, levels: Array.from({ length: 9 }, (_, level) => ({ level, format: block.list?.ordered ? LevelFormat.DECIMAL : LevelFormat.BULLET,
      text: block.list?.ordered ? `%${level + 1}.` : '•', start: block.list?.start ?? 1, suffix: LevelSuffix.SPACE,
      style: { paragraph: { indent: { left: twips((level + 1) * model.typography.fontSizePt), hanging: twips(model.typography.fontSizePt) } } } })) })
  }
  return { config: definitions }
}

export function spaceKindStyle(kind: WordSpaceKind): string {
  if (/^h[1-6]$/.test(kind)) return `Heading${kind.slice(1)}`
  return ({ body: 'BodyText', formula: 'Formula', table: 'TableText', image: 'Normal', tableCaption: 'TableCaption', figureCaption: 'FigureCaption' } as Record<string, string>)[kind]
}

function paragraphProperties(p: WordDocumentModel['typography']['bodyParagraph']) {
  if (!p) return {}
  const s = p.lineSpacing
  const alignment = p.alignment === 'justify' ? AlignmentType.JUSTIFIED : p.alignment === 'distribute' ? AlignmentType.DISTRIBUTE : p.alignment
  if ('pt' in s) return { alignment, spacing: { line: twips(s.pt), lineRule: s.kind === 'exact' ? LineRuleType.EXACT : LineRuleType.AT_LEAST } }
  const multiple = s.kind === 'multiple' ? s.value : s.kind === 'oneAndHalf' ? 1.5 : s.kind === 'double' ? 2 : 1
  return { alignment, spacing: { line: Math.round(multiple * 240), lineRule: LineRuleType.AUTO } }
}
