import { expect, it } from 'vitest'
import { Text } from '@codemirror/state'
import { TreeFragment } from '@lezer/common'
import { markdownStructureParser } from '../src/parse/markdownStructure'
import { extractFigureIndex } from '../src/figures/model'
import { makeState } from './helpers'
import { exportHtml, exportRichHtml } from '../src/export/html'

const image = '![**Flow**](flow.png){#fig:flow}'
const source = `# 5 Chapter {number=5}\nBefore [-@fig:flow].\n${image}\nAfter.\n![Other](other.png){#fig:other}\nTail.`

it('projects standalone image lines into isolated paragraphs without blank lines or source changes', () => {
  const parser = markdownStructureParser(), doc = Text.of(source.split('\n')), tree = parser.parse(source)
  const index = extractFigureIndex(tree, doc)
  expect(index.figures.map(figure => figure.label)).toEqual(['fig:flow', 'fig:other'])
  const children = []
  for (let node = tree.topNode.firstChild; node; node = node.nextSibling) children.push([node.name, source.slice(node.from, node.to)])
  expect(children).toContainEqual(['Paragraph', image])
  expect(children).toContainEqual(['Paragraph', 'Before [-@fig:flow].'])
  expect(children).toContainEqual(['Paragraph', 'After.'])
  expect(doc.toString()).toBe(source)
})

it('retains inline, code, math, table, quote and list ownership', () => {
  const doc = ['`inline', image, 'code`', '', '$$ ', image, '$$', '', '```md', image, '```', '',
    `Prose ${image} suffix`, '', `> ${image}`, '', `- ${image}`, '', '| A |', '|---|', `| ${image} |`].join('\n')
  expect(extractFigureIndex(markdownStructureParser().parse(doc), Text.of(doc.split('\n'))).figures).toEqual([])
})

it('resolves reference images and consecutive figures with horizontal whitespace', () => {
  const doc = 'Before\n  ![First][asset]{#fig:first}  \n![Second](b.png){#fig:second}\nAfter\n\n[asset]: a.png'
  const index = extractFigureIndex(markdownStructureParser().parse(doc), Text.of(doc.split('\n')))
  expect(index.figures.map(figure => [figure.label, figure.src])).toEqual([['fig:first', 'a.png'], ['fig:second', 'b.png']])
})

it('matches incremental and fresh parses when an image becomes inline and standalone again', () => {
  const parser = markdownStructureParser(), original = parser.parse(source), at = source.indexOf(image)
  const changed = source.slice(0, at) + 'Inline ' + source.slice(at)
  const fragments = TreeFragment.applyChanges(TreeFragment.addTree(original), [{ fromA: at, toA: at, fromB: at, toB: at + 7 }])
  const edited = parser.parse(changed, fragments)
  expect(edited.toString()).toBe(parser.parse(changed).toString())
  expect(extractFigureIndex(edited, Text.of(changed.split('\n'))).figures.map(figure => figure.label)).toEqual(['fig:other'])
  const restored = TreeFragment.applyChanges(TreeFragment.addTree(edited), [{ fromA: at, toA: at + 7, fromB: at, toB: at }])
  const restoredTree = parser.parse(source, restored)
  expect(restoredTree.toString()).toBe(original.toString())
  expect(extractFigureIndex(restoredTree, Text.of(source.split('\n'))).figures).toHaveLength(2)
})

it('shares numbered standalone figures and references with HTML exports', async () => {
  const state = makeState(source)
  for (const html of [exportHtml(state), await exportRichHtml(state)]) {
    expect(html).toContain('id="fig:flow"')
    expect(html).toContain('href="#fig:flow"')
    expect(html).not.toContain('{#fig:flow}')
  }
  expect(state.doc.toString()).toBe(source)
})
