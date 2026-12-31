import { expect, it } from 'vitest'
import JSZip from 'jszip'
import { makeState } from './helpers'
import { DEFAULT_PRINT_SETUP } from '../src/export/printSetup'
import { prepareWordDocument } from '../src/export/word/prepare'
import { writeWordDocument } from '../src/export/word/write'
import { WORD_SPACE_KINDS, type WordTypography } from '../src/export/word/model'

it('exports native 15.6 pt grid and independent paragraph snaps without flattening auto spacing', async () => {
  const typography: WordTypography = { fontSizePt: 12, chineseFont: 'FangSong', westernFont: 'Times New Roman', headingFont: 'FangSong', paragraphIndentChars: 0, lineHeight: 1.5,
    lineGrid: { enabled: true, pitchPt: 15.6, body: false, headings: { h1: true, h2: false, h3: true, h4: true, h5: true, h6: true } },
    bodyParagraph: { alignment: 'left', lineSpacing: { kind: 'oneAndHalf' } },
    spaces: Object.fromEntries(WORD_SPACE_KINDS.map(kind => [kind, { before: 0, after: 0 }])) as WordTypography['spaces'], inlineFormulaSpace: { before: 0, after: 0 } }
  const source = '# Heading\n\nBody text\n\n## Second\n\n| A |\n|---|\n| B |\n\n$$\nx^2\n$$'
  const model = await prepareWordDocument(makeState(source), typography, DEFAULT_PRINT_SETUP)
  const zip = await JSZip.loadAsync(await writeWordDocument(model, []))
  const xml = await zip.file('word/document.xml')!.async('string')
  expect(xml).toMatch(/<w:docGrid[^>]*w:type="lines"[^>]*w:linePitch="312"/)
  const paragraphs = xml.match(/<w:p>[\s\S]*?<\/w:p>/g) ?? []
  const paragraph = (text: string) => paragraphs.find(p => p.includes(`<w:t xml:space="preserve">${text}</w:t>`))
  expect(paragraph('Heading')).toContain('<w:snapToGrid/>')
  for (const text of ['Body text', 'Second', 'A', 'B']) expect(paragraph(text)).toContain('<w:snapToGrid w:val="false"/>')
  expect(paragraphs.find(p => p.includes('w:pStyle w:val="Formula"'))).toContain('<w:snapToGrid w:val="false"/>')
  expect(await zip.file('word/styles.xml')!.async('string')).toMatch(/w:line="360"[^>]*w:lineRule="auto"/)
  const disabled = await JSZip.loadAsync(await writeWordDocument({ ...model, typography: { ...typography, lineGrid: { ...typography.lineGrid!, enabled: false } } }, []))
  expect(await disabled.file('word/document.xml')!.async('string')).not.toContain('w:type="lines"')
})
