import { expect, it } from 'vitest'
import JSZip from 'jszip'
import { makeState } from './helpers'
import { DEFAULT_PRINT_SETUP } from '../src/export/printSetup'
import { prepareWordDocument } from '../src/export/word/prepare'
import { writeWordDocument } from '../src/export/word/write'
import { WORD_SPACE_KINDS, type WordTypography } from '../src/export/word/model'

const value = (size: number, alignment: 'right' | 'center' | 'left', rule: 'oneAndHalf' | 'double' | 'exact') => ({
  fontSizePt: size, chineseFont: `CJK${size}`, westernFont: `Latin${size}`, alignment,
  lineSpacing: rule === 'exact' ? { kind: 'exact' as const, pt: 25.5 } : { kind: rule }, indentChars: 2,
  beforePt: 3.25, afterPt: 5.5, documentAlignment: false,
})
const typography: WordTypography = {
  fontSizePt: 12, chineseFont: 'BodyCJK', westernFont: 'BodyLatin', headingFont: 'Heading', paragraphIndentChars: 0, lineHeight: 1.6,
  spaces: Object.fromEntries(WORD_SPACE_KINDS.map(kind => [kind, { before: 3, after: 5 }])) as WordTypography['spaces'],
  inlineFormulaSpace: { before: 0, after: 0 },
  objects: { tableText: value(13.5, 'right', 'oneAndHalf'), tableCaption: value(15, 'left', 'double'), figureCaption: value(16, 'center', 'exact') },
}
const source = '---\nchapters: true\n---\n# Chapter\nTable: Caption {#tbl:a}\n| Left | Right |\n|:---|---:|\n| $S_1^s$ | Value |\n\n![Figure caption](plot.png){#fig:a}\n\nSee [@tbl:a], [@fig:a].'

it('keeps three native object styles independent and retains editable math, captions and REF fields', async () => {
  const model = await prepareWordDocument(makeState(source), typography, DEFAULT_PRINT_SETUP)
  const zip = await JSZip.loadAsync(await writeWordDocument(model, [{ src: 'plot.png', type: 'png', data: Uint8Array.from([137, 80, 78, 71]), widthPt: 100, heightPt: 50 }]))
  const xml = await zip.file('word/styles.xml')!.async('string')
  for (const [id, size, alignment, line, rule] of [
    ['TableText', 13.5, 'right', 360, 'auto'], ['TableCaption', 15, 'left', 480, 'auto'], ['FigureCaption', 16, 'center', 510, 'exact'],
  ] as const) {
    const style = xml.match(new RegExp(`<w:style[^>]*w:styleId="${id}"[^>]*>[\\s\\S]*?</w:style>`))?.[0]
    expect(style).toContain(`w:eastAsia="CJK${size}"`)
    expect(style).toContain(`w:ascii="Latin${size}"`)
    expect(style).toContain(`<w:sz w:val="${size}pt"`)
    expect(style).toContain(`<w:jc w:val="${alignment}"`)
    expect(style).toContain(`w:line="${line}"`)
    expect(style).toContain(`w:lineRule="${rule}"`)
    expect(style).toContain('w:firstLineChars="200"')
    expect(style).toContain('w:before="65"')
    expect(style).toContain('w:after="110"')
  }
  const document = await zip.file('word/document.xml')!.async('string')
  const table = document.match(/<w:tbl>[\s\S]*?<\/w:tbl>/)?.[0]
  expect(table).toContain('w:tblHeader')
  expect(table).toContain('<m:sSubSup>')
  expect(table).not.toContain('<w:jc w:val="left"')
  expect(document).toContain('SEQ Table')
  expect(document).toContain('SEQ Figure')
  expect(document).toContain(`REF ${model.targets['tbl:a'].bookmark}`)
  expect(document).toContain(`REF ${model.targets['fig:a'].bookmark}`)
})

it('preserves authored column alignment when following the document', async () => {
  const objects = typography.objects!
  const model = await prepareWordDocument(makeState(source), { ...typography, objects: { ...objects, tableText: { ...objects.tableText, documentAlignment: true } } }, DEFAULT_PRINT_SETUP)
  const zip = await JSZip.loadAsync(await writeWordDocument(model, [{ src: 'plot.png', type: 'png', data: Uint8Array.from([137, 80, 78, 71]), widthPt: 100, heightPt: 50 }]))
  const document = await zip.file('word/document.xml')!.async('string')
  const table = document.match(/<w:tbl>[\s\S]*?<\/w:tbl>/)?.[0]
  expect(table).toContain('<w:jc w:val="left"')
  expect(table).toContain('<w:jc w:val="right"')
})
