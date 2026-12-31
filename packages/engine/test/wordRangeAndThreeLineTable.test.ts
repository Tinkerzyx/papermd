import { expect, it } from 'vitest'
import JSZip from 'jszip'
import { makeState } from './helpers'
import { markdownStructureParser } from '../src/parse/markdownStructure'
import { DEFAULT_PRINT_SETUP } from '../src/export/printSetup'
import { prepareWordDocument } from '../src/export/word/prepare'
import { writeWordDocument } from '../src/export/word/write'
import { WORD_SPACE_KINDS, type WordTypography } from '../src/export/word/model'

const typography: WordTypography = { fontSizePt: 12, chineseFont: 'FangSong', westernFont: 'Times New Roman', headingFont: 'Helvetica Neue', paragraphIndentChars: 0, lineHeight: 1.6,
  spaces: Object.fromEntries(WORD_SPACE_KINDS.map(kind => [kind, { before: 0, after: 0 }])) as WordTypography['spaces'], inlineFormulaSpace: { before: 0, after: 0 } }
const text = '本轮测试中，第一组样本的合格率为42.5~61.8%。换用另一组样本后，在相同的测试条件下，第二组样本的合格率约为52~65%。'
async function exported(source: string) {
  const model = await prepareWordDocument(makeState(source), typography, DEFAULT_PRINT_SETUP)
  const zip = await JSZip.loadAsync(await writeWordDocument(model, []))
  return zip.file('word/document.xml')!.async('string')
}

it('keeps numeric ranges literal without losing explicit subscript and superscript semantics', async () => {
  const tree = markdownStructureParser().parse(text)
  const subs: number[] = []
  tree.iterate({ enter: node => { if (node.name === 'Subscript') subs.push(node.from) } })
  expect(subs).toEqual([])
  const xml = await exported(text)
  expect(xml).toContain(text)
  expect(xml).not.toContain('w:vertAlign')
  const explicit = await exported('H~2~O and x^2^ with 12~3~, ~~removed~~ and 10~20、30~40')
  expect(explicit).toContain('w:val="subscript"')
  expect(explicit).toContain('w:val="superscript"')
  expect(explicit).toContain('w:strike')
  expect(explicit).toContain('10~20、30~40')
  const chain = await exported('10~20~30')
  expect(chain).toContain('10~20~30')
  expect(chain).not.toContain('w:vertAlign')
})

it('keeps a header-only table outer bottom rule at 1 pt', async () => {
  const xml = await exported('| Header |\n|---|')
  const table = xml.match(/<w:tbl>[\s\S]*?<\/w:tbl>/)?.[0] ?? ''
  expect(table).toMatch(/<w:bottom[^>]*w:val="single"[^>]*w:sz="8"/)
  expect(table).not.toContain('<w:tcBorders>')
  expect(table).not.toContain('<w:shd')
})

it('writes three-line tables with 1 pt outer horizontal rules, a 0.5 pt header rule, and no fills or grids', async () => {
  const xml = await exported('Table: Sample {#tbl:a}\n| A | B |\n|---|---|\n| 1 | $S_1^s$ |\n| 2 | 3 |\n\nSee [@tbl:a].')
  const table = xml.match(/<w:tbl>[\s\S]*?<\/w:tbl>/)?.[0] ?? ''
  expect(table).toMatch(/<w:top[^>]*w:val="single"[^>]*w:sz="8"/)
  expect(table).toMatch(/<w:bottom[^>]*w:val="single"[^>]*w:sz="8"/)
  for (const side of ['left', 'right', 'insideH', 'insideV']) expect(table).toMatch(new RegExp(`<w:${side}[^>]*w:val="nil"`))
  expect(table).not.toContain('<w:shd')
  const rows = table.match(/<w:tr>[\s\S]*?<\/w:tr>/g) ?? []
  expect(rows).toHaveLength(3)
  expect(rows[0]?.match(/<w:bottom[^>]*w:val="single"[^>]*w:sz="4"/g)).toHaveLength(2)
  for (const row of rows.slice(1)) expect(row).not.toMatch(/<w:bottom[^>]*w:val="single"/)
  expect(table).toContain('w:tblHeader')
  expect(table).toContain('<m:sSubSup>')
  expect(xml).toContain('SEQ Table')
  expect(xml).toContain('REF OMD_Table_')
})
