import { expect, it } from 'vitest'
import { Text } from '@codemirror/state'
import { markdownStructureParser } from '../src/parse/markdownStructure'
import { extractFigureIndex, figureReferenceText } from '../src/figures/model'
it('numbers standalone figures by chapter with stable labels and independent counters', () => {
  const source = `---\nchapters: true\nfigureTitle: 图\nfigPrefix: 图\nfigureTemplate: '$$figureTitle$$$$i$$ $$t$$'\n---\n\n# 5 Chapter {number=5}\n\n![**First**](a.png){#fig:first}\n\n![Second](b.png){#fig-second}\n\nInline ![icon](c.png) text\n\n\x60![fake](d.png){#fig:fake}\x60\n\n# 6 Next\n\n![Third](c.png){#fig:third}`
  const index = extractFigureIndex(markdownStructureParser().parse(source), Text.of(source.split('\n')))
  expect(index.figures.map(f => f.number)).toEqual(['5.1', '5.2', '6.1'])
  expect(index.figures[0].caption.title).toBe('First')
  expect(figureReferenceText('[@fig:first]', index)).toBe('图5.1')
  expect(figureReferenceText('[-@fig:first]', index)).toBe('5.1')
  expect(figureReferenceText('@fig-second', index)).toBe('图5.2')
})
it('reports duplicate labels, ignores code, and preserves manual title numbers', () => {
  const source = '![图5.3 Manual](a.png){#fig:a}\n\n![Duplicate](b.png){#fig:a}\n\n```\n![Fake](c.png){#fig:fake}\n```'
  const index = extractFigureIndex(markdownStructureParser().parse(source), Text.of(source.split('\n')))
  expect(index.figures).toHaveLength(2)
  expect(index.duplicates).toEqual(['fig:a'])
  expect(index.figures[0].caption.title).toBe('图5.3 Manual')
  expect(figureReferenceText('[@fig:a]', index)).toBe('Figure ??')
  expect(new Set(index.figures.map(f => f.id)).size).toBe(2)
})
it('exports figure captions, labels and references consistently', async () => {
  const { makeState } = await import('./helpers')
  const { exportHtml, exportRichHtml } = await import('../src/export/html')
  const state = makeState('See [@fig:a].\n\n![**Caption**](https://example.test/a.png){#fig:a}')
  for (const html of [exportHtml(state), await exportRichHtml(state)]) {
    expect(html).toContain('<figure class="omd-indexed-figure" id="fig:a">')
    expect(html).toContain('<figcaption>Figure 1. <strong>Caption</strong></figcaption>')
    expect(html).toContain('href="#fig:a">Figure 1</a>')
    expect(html).not.toContain('{#fig:a}')
  }
})
it('uses a separate counter from tables and handles reference-style images', async () => {
  const { extractEquations } = await import('../src/math/model')
  const source = '# 1 Chapter\n\n![One][image]\n\n| A |\n|---|\n| 1 |\n\n![Two](b.png){#fig:b}\n\n[image]: a.png'
  const snapshot = extractEquations(markdownStructureParser().parse(source), Text.of(source.split('\n')))
  expect(snapshot.figures?.figures.map(f => f.number)).toEqual(['1', '2'])
  expect(snapshot.tables?.tables.map(t => t.number)).toEqual(['1'])
})

it('keeps a literal figure reference literal when serializing rich-text paste', async () => {
  const { escapePasteText } = await import('../src/paste/triggerPolicy')
  expect(escapePasteText('@fig-example', 'paragraph', 'minimal')).toBe('\\@fig-example')
})
