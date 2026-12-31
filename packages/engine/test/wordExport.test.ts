import { expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import JSZip from 'jszip'
import { makeState } from './helpers'
import { DEFAULT_PRINT_SETUP } from '../src/export/printSetup'
import { prepareWordDocument } from '../src/export/word/prepare'
import { writeWordDocument } from '../src/export/word/write'
import { WORD_SPACE_KINDS, type WordTypography } from '../src/export/word/model'

const typography: WordTypography = {
  fontSizePt: 13.5, chineseFont: 'FangSong', westernFont: 'Times New Roman', headingFont: 'Helvetica Neue', paragraphIndentChars: 2, lineHeight: 1.6,
  spaces: Object.fromEntries(WORD_SPACE_KINDS.map(kind => [kind, { before: 3, after: 5 }])) as WordTypography['spaces'],
  inlineFormulaSpace: { before: 3, after: 5 },
}
const source = String.raw`---
chapters: true
tableTitle: 表
tblPrefix: 表
figureTitle: 图
figPrefix: 图
tableTemplate: '$$tableTitle$$$$i$$ $$t$$'
figureTemplate: '$$figureTitle$$$$i$$ $$t$$'
---
# 5 Chapter {#sec:five number=5}
See [-@eq:last], [@tbl:data], and [@fig:plot].
Natural next paragraph $S_1^s$.

$$
X_i^{\mathrm{avg}}=\frac{X_i^s}{\delta_t}\tag{99.3}\label{eq:first}
$$
$$
\begin{aligned}a&=b+c\\d&=e\end{aligned}\label{eq:last}
$$
Table: **Caption** {#tbl:data}
| A | B |
|---|---|
| $S_1^s$ | [-@eq:last] |

![Plot](plot.png){#fig:plot}

{++New text++} with [12] and [Author](https://example.test).
# 6 Next {number=6}
$$x\label{eq:next}$$
`

it('exports the shared desktop acceptance sample with both chapters and its local image', async () => {
  const sample = join(dirname(fileURLToPath(import.meta.url)), '../../../docs/guides/sample')
  const markdown = readFileSync(join(sample, 'chapter.md'), 'utf8').replace(/\r\n/g, '\n')
  const model = await prepareWordDocument(makeState(markdown), typography, DEFAULT_PRINT_SETUP)
  const asset = '示例图.png'
  const bytes = await writeWordDocument(model, [{
    src: asset, data: new Uint8Array(readFileSync(join(sample, asset))), type: 'png', widthPt: 96, heightPt: 96,
  }])
  const zip = await JSZip.loadAsync(bytes)
  const xml = await zip.file('word/document.xml')!.async('string')
  for (const [key, number] of Object.entries({
    'eq:mean': '1.1', 'fig:signal': '1.1', 'tbl:samples': '1.1',
    'eq:delta': '2.1', 'fig:repeat': '2.1', 'tbl:delta': '2.1',
  })) {
    expect(model.targets[key].number).toBe(number)
    expect(xml).toContain(`REF ${model.targets[key].bookmark}`)
  }
  expect(xml.match(/<w:drawing>/g)).toHaveLength(2)
  expect(xml).toContain('<m:f>')
  expect(xml).toContain('w:val="8B0000"')
})

it('exports editable formulas, chapter SEQ fields, bookmarked REF fields and independent counters', async () => {
  const model = await prepareWordDocument(makeState(source), typography, DEFAULT_PRINT_SETUP)
  expect(model.targets['eq:first'].number).toBe('5.1')
  expect(model.targets['eq:last'].number).toBe('5.2')
  expect(model.targets['eq:next'].number).toBe('6.1')
  expect(model.targets['tbl:data'].number).toBe('5.1')
  expect(model.targets['fig:plot'].number).toBe('5.1')
  const zip = await JSZip.loadAsync(await writeWordDocument(model, [{ src: 'plot.png', data: Uint8Array.from([137, 80, 78, 71]), type: 'png', widthPt: 100, heightPt: 50 }]))
  const xml = await zip.file('word/document.xml')!.async('string')
  expect(xml).toContain('<m:f>')
  expect(xml).toContain('<m:sSub>')
  expect(xml).toContain('SEQ Equation \\s 1')
  expect(xml).toContain('SEQ Figure \\s 1')
  expect(xml).toContain('SEQ Table \\s 1')
  expect(xml).toContain(`REF ${model.targets['eq:last'].bookmark}`)
  expect(xml).toContain('w:tblHeader')
  expect(xml).toContain('w:val="8B0000"')
  expect(xml).toContain('[12]')
  expect(xml).not.toContain('99.3')
  expect(xml).not.toContain('fig:plot')
  const rels = await zip.file('word/_rels/document.xml.rels')!.async('string')
  expect(rels).not.toContain('relationships/hyperlink')
  expect(rels).not.toContain('https://example.test')
  expect(Object.keys(zip.files).some(file => file.startsWith('word/media/'))).toBe(true)
  const styles = await zip.file('word/styles.xml')!.async('string')
  expect(styles).toContain('w:sz w:val="13.5pt"')
  expect(styles).toContain('w:eastAsia="FangSong"')
  expect(styles).toContain('w:firstLineChars="200"')
  expect(xml).toContain('w:before="160"')
  expect(source).toContain(String.raw`\tag{99.3}`)
})

it('keeps unnumbered formulas unnumbered and never rasterizes conversion failures', async () => {
  const model = await prepareWordDocument(makeState('$$x\\notag$$\n\n$$y$$'), typography, DEFAULT_PRINT_SETUP)
  expect(model.blocks.filter(b => b.kind === 'formula').map(b => b.target?.number)).toEqual([undefined, '1'])
  const invalid = await prepareWordDocument(makeState('$$\\unknownWordCommand{x}$$'), typography, DEFAULT_PRINT_SETUP)
  await expect(writeWordDocument(invalid, [])).rejects.toThrow('Line 1: Formula conversion failed')
})

it('reports unresolved and duplicate labels rather than guessing or flattening references', async () => {
  const missing = await prepareWordDocument(makeState('See [-@eq:missing].'), typography, DEFAULT_PRINT_SETUP)
  await expect(writeWordDocument(missing, [])).rejects.toThrow('Unresolved reference: eq:missing')
  await expect(prepareWordDocument(makeState('$$x\\label{eq:a}$$\n\n$$y\\label{eq:a}$$'), typography, DEFAULT_PRINT_SETUP)).rejects.toThrow('Duplicate label: eq:a')
})

it('honors cancellation and leaves the original source unchanged', async () => {
  const state = makeState(source), controller = new AbortController()
  controller.abort()
  await expect(prepareWordDocument(state, typography, DEFAULT_PRINT_SETUP, controller.signal)).rejects.toThrow()
  expect(state.doc.toString()).toBe(source)
})

it('rejects active image sources before any host image resolver is used', async () => {
  await expect(prepareWordDocument(makeState('![alt](javascript:alert%281%29)'), typography, DEFAULT_PRINT_SETUP)).rejects.toThrow('Unsupported image URL')
})

it('preserves code line breaks and formula content at table spacing boundaries', async () => {
  const model = await prepareWordDocument(makeState('```text\nalpha\nbeta\n```\n\n$$x+y$$\n\n| A |\n|---|\n| B |'), typography, DEFAULT_PRINT_SETUP)
  const zip = await JSZip.loadAsync(await writeWordDocument(model, []))
  const xml = await zip.file('word/document.xml')!.async('string')
  expect(xml).toContain('<w:br/>')
  expect(xml).toContain('alpha')
  expect(xml).toContain('beta')
  expect(xml).toContain('<m:oMath>')
  expect(xml).toContain('SEQ Equation')
  expect(xml).toContain('w:after="160"')
})

it('keeps standalone inline formulas unindented and untitled images in their own layout boxes', async () => {
  const model = await prepareWordDocument(makeState('Body\n$S_1^s$\nBody again\n\n![](plot.png)'), typography, DEFAULT_PRINT_SETUP)
  expect(model.blocks[1]).toMatchObject({ kind: 'paragraph', space: 'formula', inlineMathOnly: true })
  expect(model.blocks[3]).toMatchObject({ kind: 'image', src: 'plot.png', alt: '' })
})

it('writes native body alignment and exact/minimum/multiple line rules independently of other styles', async () => {
  for (const lineSpacing of [{ kind: 'exact', pt: 24 }, { kind: 'atLeast', pt: 24 }, { kind: 'multiple', value: 1.5 }] as const) {
    const model = await prepareWordDocument(makeState('Body'), { ...typography, bodyParagraph: { alignment: 'justify', lineSpacing } }, DEFAULT_PRINT_SETUP)
    const zip = await JSZip.loadAsync(await writeWordDocument(model, []))
    const xml = await zip.file('word/styles.xml')!.async('string')
    const body = xml.slice(xml.indexOf('w:styleId="BodyText"'), xml.indexOf('w:styleId="Caption"'))
    expect(body).toContain('w:jc w:val="both"')
    expect(body).toContain(`w:line="${'pt' in lineSpacing ? 480 : 360}"`)
    expect(body).toContain(`w:lineRule="${lineSpacing.kind === 'atLeast' ? 'atLeast' : lineSpacing.kind === 'exact' ? 'exact' : 'auto'}"`)
  }
})

it('writes shared landscape paper once, margins, native heading breaks, title and PAGE field', async () => {
  const state = makeState('# One\n\nBody\n\n## Two\n\n### Three\n\n# Four')
  const model = await prepareWordDocument(state, typography, {
    ...DEFAULT_PRINT_SETUP, paper: 'letter', orientation: 'landscape', headingPageBreak: 'h1-h2',
    marginTopMm: 12.7, marginRightMm: 25.4, marginBottomMm: 38.1, marginLeftMm: 19.1,
    headerFooter: true, headerTitle: '示例标题 & tests',
  })
  const zip = await JSZip.loadAsync(await writeWordDocument(model, []))
  const xml = await zip.file('word/document.xml')!.async('string')
  expect(xml.match(/<w:pgSz [^>]+/u)?.[0]).toContain('w:orient="landscape"')
  expect(xml).toContain('w:w="15840" w:h="12240"')
  const margins = xml.match(/<w:pgMar [^>]+/u)?.[0]
  for (const attr of ['top="720"', 'right="1440"', 'bottom="2160"', 'left="1083"']) expect(margins).toContain(attr)
  // The docx default header position is 12.5 mm, outside smaller page margins.
  expect(margins).toContain('w:header="240"')
  expect(margins).toContain('w:footer="720"')
  const breaks = (xml.match(/<w:p>[\s\S]*?<\/w:p>/g) ?? []).filter(p => p.includes('<w:pageBreakBefore/>'))
  expect(breaks).toHaveLength(2)
  expect(breaks[0]).toContain('Two')
  expect(breaks[1]).toContain('Four')
  expect(await zip.file('word/header1.xml')!.async('string')).toContain('示例标题 &amp; tests')
  expect(await zip.file('word/footer1.xml')!.async('string')).toContain('PAGE')
  const off = await JSZip.loadAsync(await writeWordDocument({ ...model, page: DEFAULT_PRINT_SETUP }, []))
  expect(await off.file('word/document.xml')!.async('string')).not.toMatch(/w:(?:headerReference|footerReference|pageBreakBefore\/)/)
})
