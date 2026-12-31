import { expect, it } from 'vitest'
import JSZip from 'jszip'
import { makeState } from './helpers'
import { DEFAULT_PRINT_SETUP } from '../src/export/printSetup'
import { prepareWordDocument } from '../src/export/word/prepare'
import { writeWordDocument } from '../src/export/word/write'
import { WORD_SPACE_KINDS, type WordTypography } from '../src/export/word/model'

it('writes independent native heading fonts, sizes, alignment, spacing and character indents while retaining outline and counters', async () => {
  const levels = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const
  const spacing: NonNullable<WordTypography['bodyParagraph']>['lineSpacing'][] = [
    { kind: 'single' }, { kind: 'oneAndHalf' }, { kind: 'double' }, { kind: 'multiple', value: 1.7 }, { kind: 'atLeast', pt: 25.5 }, { kind: 'exact', pt: 28.5 },
  ]
  const heading = (index: number) => ({ fontSizePt: 24 - index, chineseFont: `Chinese${index}`, westernFont: `Western${index}`, alignment: 'center' as const, lineSpacing: spacing[index], indentChars: 2 })
  const typography: WordTypography = {
    fontSizePt: 12, chineseFont: 'Body CJK', westernFont: 'Body Latin', headingFont: 'Legacy', paragraphIndentChars: 0, lineHeight: 1.6,
    spaces: Object.fromEntries(WORD_SPACE_KINDS.map(kind => [kind, { before: 3, after: 5 }])) as WordTypography['spaces'], inlineFormulaSpace: { before: 0, after: 0 },
    headings: { h1: heading(0), h2: heading(1), h3: heading(2), h4: heading(3), h5: heading(4), h6: heading(5) },
  }
  const source = '---\nchapters: true\n---\n' + levels.map((_, index) => `${'#'.repeat(index + 1)} Heading ${index + 1}`).join('\n') + '\n\nBody\n$$x\\label{eq:a}$$\nSee [-@eq:a].'
  const model = await prepareWordDocument(makeState(source), typography, DEFAULT_PRINT_SETUP)
  const zip = await JSZip.loadAsync(await writeWordDocument(model, []))
  const styles = await zip.file('word/styles.xml')!.async('string')
  for (const [index] of levels.entries()) {
    const xml = styles.match(new RegExp(`<w:style[^>]*w:styleId="Heading${index + 1}"[^>]*>[\\s\\S]*?</w:style>`))?.[0]
    expect(xml).toBeTruthy()
    expect(xml).toContain(`w:eastAsia="Chinese${index}"`)
    expect(xml).toContain(`w:ascii="Western${index}"`)
    expect(xml).toContain(`<w:sz w:val="${24 - index}pt"`)
    expect(xml).toContain('<w:jc w:val="center"')
    expect(xml).toContain('w:firstLineChars="200"')
    expect(xml).toContain(`<w:outlineLvl w:val="${index}"`)
    expect(xml).toContain(`w:line="${[240, 360, 480, 408, 510, 570][index]}"`)
    expect(xml).toContain(`w:lineRule="${index === 4 ? 'atLeast' : index === 5 ? 'exact' : 'auto'}"`)
  }
  const document = await zip.file('word/document.xml')!.async('string')
  expect(document).toContain('w:numPr')
  expect(document).toContain('SEQ Equation')
  expect(document).toContain(`REF ${model.targets['eq:a'].bookmark}`)
  expect(document).toContain('w:before="160"')
  expect(model.blocks.filter(block => block.kind === 'paragraph' && block.heading)).toHaveLength(6)
})
