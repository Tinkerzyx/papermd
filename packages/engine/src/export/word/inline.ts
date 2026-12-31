import { ImageRun, Math as OfficeMath, SimpleField, TextRun, type IRunOptions, type ParagraphChild } from 'docx'
import { latexToMath } from 'docx/math'
import type { CellNode } from '../../parse/cell'
import { readEquationReference, readFigureReference, readTableReference } from '../../semantic/objectReferences'
import { WordExportError, type WordAsset, type WordDocumentModel, type WordTarget } from './model'

type RunFormat = Pick<IRunOptions, 'bold' | 'italics' | 'strike' | 'underline' | 'subScript' | 'superScript' | 'highlight' | 'color' | 'font' | 'size'>
export type InlineFormat = { -readonly [Key in keyof RunFormat]: RunFormat[Key] }

/** Native fields retain formatted cached results on the first open as well as an instruction. */
class StyledField extends SimpleField {
  constructor(instruction: string, cached: string, format: InlineFormat = {}) {
    super(instruction)
    this.root.push(new TextRun({ ...format, text: cached }))
  }
}
export function numberFields(target: WordTarget, depth: number): ParagraphChild[] {
  const result: ParagraphChild[] = []
  if (target.chapter) result.push(new StyledField(`STYLEREF ${depth} \\s`, target.chapter), new TextRun('.'))
  result.push(new StyledField(`SEQ ${target.kind}${target.chapter ? ` \\s ${depth}` : ''} \\* ARABIC`, String(target.ordinal)))
  return result
}

export function inlineContent(nodes: readonly CellNode[], model: WordDocumentModel, assets: readonly WordAsset[], line: number, format: InlineFormat = {}): ParagraphChild[] {
  const children: ParagraphChild[] = []
  for (const node of nodes) {
    if (node.type === 'text' || node.type === 'code' || node.type === 'pre') {
      for (const [index, text] of node.text.split('\n').entries()) {
        if (index) children.push(new TextRun({ ...format, break: 1 }))
        children.push(new TextRun({ ...format, font: node.type === 'text' ? format.font : 'Menlo', text }))
      }
    } else if (node.type === 'br') children.push(new TextRun({ ...format, break: 1 }))
    else if (node.type === 'math' || node.type === 'equation-ref') {
      const reference = referenceParts(node.text)
      if (reference) {
        const target = model.targets[reference.label]
        if (!target) throw new WordExportError(line, `Unresolved reference: ${reference.label}`)
        const prefix = reference.equation ? (reference.brackets ? '(' : '') : reference.suppressed ? '' : `${target.referencePrefix}${/[\u3400-\u9fff]$/.test(target.referencePrefix) ? '' : ' '}`
        children.push(new TextRun({ ...format, text: prefix }), new StyledField(`REF ${target.bookmark} \\h`, target.number, { color: '0066CC', ...format }))
        if (reference.brackets) children.push(new TextRun({ ...format, text: ')' }))
      } else children.push(wordMath(node.text, line))
    } else if (node.type === 'image') {
      const asset = assets.find(a => a.src === node.src)
      if (!asset) throw new WordExportError(line, `Image unavailable: ${node.src}`)
      children.push(new ImageRun({ type: asset.type, data: asset.data, transformation: { width: asset.widthPt * 96 / 72, height: asset.heightPt * 96 / 72 }, altText: { title: node.alt, description: node.alt, name: node.alt } }))
    } else if (node.type === 'hr') children.push(new TextRun({ ...format, text: '—' }))
    else {
      const next: InlineFormat = { ...format }
      if (node.type === 'strong') next.bold = true
      if (node.type === 'em') next.italics = true
      if (node.type === 'del') next.strike = true
      if (node.type === 'underline') next.underline = {}
      if (node.type === 'sub') next.subScript = true
      if (node.type === 'sup') next.superScript = true
      if (node.type === 'mark') next.highlight = 'yellow'
      if (node.type === 'review-addition') next.color = '8B0000'
      if (node.type === 'kbd') next.font = 'Menlo'
      children.push(...inlineContent(node.children, model, assets, line, next))
    }
  }
  return children
}

export function wordMath(tex: string, line: number): OfficeMath {
  try { return new OfficeMath({ children: latexToMath(tex) }) }
  catch (error) { throw new WordExportError(line, `Formula conversion failed: ${error instanceof Error ? error.message : String(error)}`) }
}

function referenceParts(source: string) {
  const eq = readEquationReference(source)
  if (eq?.to === source.length) return { label: eq.label, equation: true, brackets: eq.kind === 'eqref', suppressed: true }
  const ref = readFigureReference(source) ?? readTableReference(source)
  return ref?.to === source.length ? { ...ref, equation: false, brackets: false } : null
}
