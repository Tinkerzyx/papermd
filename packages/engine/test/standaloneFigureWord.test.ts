import { expect, it } from 'vitest'
import JSZip from 'jszip'
import { makeState } from './helpers'
import { DEFAULT_PRINT_SETUP } from '../src/export/printSetup'
import { prepareWordDocument } from '../src/export/word/prepare'
import { writeWordDocument } from '../src/export/word/write'
import { WORD_SPACE_KINDS, type WordTypography } from '../src/export/word/model'

it('exports adjacent standalone figure lines with chapter numbering, editable captions and native references', async () => {
  const source = '---\nchapters: true\n---\n# 5 Chapter {number=5}\nSee [-@fig:flow].\n![Flow](flow.png){#fig:flow}\n![Other](other.png){#fig:other}\nText [@fig:other].'
  const state = makeState(source)
  const typography: WordTypography = { fontSizePt: 12, chineseFont: 'FangSong', westernFont: 'Times New Roman', headingFont: 'Helvetica Neue', paragraphIndentChars: 0, lineHeight: 1.6,
    spaces: Object.fromEntries(WORD_SPACE_KINDS.map(kind => [kind, { before: 0, after: 0 }])) as WordTypography['spaces'], inlineFormulaSpace: { before: 0, after: 0 } }
  const model = await prepareWordDocument(state, typography, DEFAULT_PRINT_SETUP)
  expect(model.targets['fig:flow'].number).toBe('5.1')
  expect(model.targets['fig:other'].number).toBe('5.2')
  expect(model.blocks.filter(block => block.kind === 'image')).toHaveLength(2)
  expect(model.blocks.filter(block => block.kind === 'paragraph' && block.space === 'figureCaption')).toHaveLength(2)
  const assets = ['flow.png', 'other.png'].map(src => ({ src, type: 'png' as const, data: Uint8Array.from([137, 80, 78, 71]), widthPt: 100, heightPt: 50 }))
  const zip = await JSZip.loadAsync(await writeWordDocument(model, assets))
  const document = await zip.file('word/document.xml')!.async('string')
  expect(document).toContain(`REF ${model.targets['fig:flow'].bookmark}`)
  expect(document).toContain(`REF ${model.targets['fig:other'].bookmark}`)
  expect(document).toContain('SEQ Figure')
  expect(document.match(/<w:drawing>/g)).toHaveLength(2)
  expect(document).not.toContain('{#fig:')
  expect(state.doc.toString()).toBe(source)
})
