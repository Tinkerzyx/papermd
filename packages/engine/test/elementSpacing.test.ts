import { afterEach, expect, it } from 'vitest'
import { EditorView } from '@codemirror/view'
import { editorExtensions, setLivePreview } from '../src/index'
import { buildLiveDecorations, drainPendingLiveBuild, livePreviewField } from '../src/decorations/build'
import { makeState } from './helpers'

const views: EditorView[] = []
afterEach(() => { views.splice(0).forEach(view => view.destroy()); document.body.replaceChildren() })
function editor(source: string) {
  const parent = document.body.appendChild(document.createElement('div'))
  const view = new EditorView({ parent, state: makeState(source, [editorExtensions({ compactMode: true, renderElementSpacing: true })], { anchor: source.length }) })
  views.push(view)
  drainPendingLiveBuild(view)
  return view
}

it('classifies standalone images and formulas separately from manually separated body lines', () => {
  const source = 'First body\nSecond body\n$x+y$\n\n![Caption](image.png){#fig:one}\n\n![ ](empty.png)\n\nBody ![inline](image.png) end\n\nTable: Caption {#tbl:one}\n\n| A |\n|---|\n| B |\n\nTail'
  const view = editor(source)
  expect(view.dom.querySelectorAll('.omd-image-line')).toHaveLength(2)
  expect(view.dom.querySelectorAll('.omd-standalone-math')).toHaveLength(1)
  expect(view.dom.querySelectorAll('.omd-spacing-image')).toHaveLength(2)
  expect(view.dom.querySelectorAll('.omd-spacing-inline-math')).toHaveLength(1)
  expect(view.dom.querySelectorAll('.omd-spacing-table-caption')).toHaveLength(1)
  expect([...view.dom.querySelectorAll('.omd-body-first')].map(line => line.textContent)).toContain('Second body')
  expect(view.dom.querySelector('.omd-image-line')?.classList.contains('omd-body-first')).toBe(false)
  expect(view.state.doc.toString()).toBe(source)
  view.dispatch(setLivePreview(false))
  expect(view.dom.querySelectorAll('.omd-image-line, .omd-standalone-math, .omd-body-text, .omd-spacing-body')).toHaveLength(0)
})

it('applies heading boundaries once, including multi-line Setext headings and their folded underline', () => {
  const source = '# One\n\n## Two\n\n### Three\n\n#### Four\n\n##### Five\n\n###### Six\n\nSetext first\nSetext last\n---\n\nTail'
  const view = editor(source)
  expect(view.dom.querySelectorAll('.omd-heading-before')).toHaveLength(7)
  expect(view.dom.querySelectorAll('.omd-heading-after')).toHaveLength(7)
  const ends = [...view.dom.querySelectorAll('.omd-heading-after')].map(element => element.textContent)
  expect(ends).toContain('Setext last')
  expect(ends).not.toContain('---')
  view.dispatch({ changes: { from: source.indexOf('Setext last'), insert: 'New text\n' } })
  drainPendingLiveBuild(view)
  const compact = (specs: ReturnType<typeof buildLiveDecorations>['specs']) => specs.filter(spec => /^line:omd-h[1-6]( |$)/.test(spec.tag)).map(spec => [spec.tag, spec.from, spec.deco.spec.class])
  expect(compact(view.state.field(livePreviewField).specs)).toEqual(compact(buildLiveDecorations(view.state).specs))
  expect(view.state.field(livePreviewField).specs.length).toBe(view.state.field(livePreviewField).deco.size)
})
