import { afterEach, expect, it } from 'vitest'
import { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { editorExtensions, setLivePreview } from '../src/index'
import { buildLiveDecorations, drainPendingLiveBuild, livePreviewField } from '../src/decorations/build'

const views: EditorView[] = []
afterEach(() => { views.splice(0).forEach(view => view.destroy()); document.body.replaceChildren() })

function editor(doc: string) {
  const parent = document.body.appendChild(document.createElement('div'))
  const errors: unknown[] = []
  const view = new EditorView({ parent, state: EditorState.create({ doc, selection: { anchor: doc.length },
    extensions: [editorExtensions(), EditorView.exceptionSink.of(error => errors.push(error))] }) })
  views.push(view)
  drainPendingLiveBuild(view)
  return { view, errors }
}

it('reveals the image source at every attached figure-label boundary and refolds on exit', () => {
  const figure = '![Caption](image.png){#fig:one}'
  const doc = `Before\n\n${figure}\n\nTail`
  const { view, errors } = editor(doc)
  const images = (specs: ReturnType<typeof buildLiveDecorations>['specs']) => specs.filter(spec => spec.tag === 'widget:image')
  expect(view.dom.querySelectorAll('.omd-image-wrap')).toHaveLength(1)
  for (const anchor of [doc.indexOf('{#'), doc.indexOf('fig:') + 4, doc.indexOf('}'), doc.indexOf('}') + 1]) {
    view.dispatch({ selection: { anchor } })
    expect(view.dom.querySelector('.omd-image-wrap')).toBeNull()
    expect(view.contentDOM.textContent).toContain(figure)
    expect(images(view.state.field(livePreviewField).specs)).toEqual(images(buildLiveDecorations(view.state).specs))
    view.dispatch({ selection: { anchor: doc.length } })
    expect(view.dom.querySelectorAll('.omd-image-wrap')).toHaveLength(1)
  }
  view.dispatch({ selection: { anchor: doc.indexOf('fig:') + 1, head: doc.indexOf('fig:') + 3 } })
  expect(view.dom.querySelectorAll('.omd-image-wrap')).toHaveLength(1)
  view.dispatch({ selection: { anchor: doc.indexOf('!['), head: doc.indexOf('}') + 1 } })
  expect(view.dom.querySelectorAll('.omd-image-wrap')).toHaveLength(1)
  view.dispatch(setLivePreview(false))
  expect(view.dom.querySelector('.omd-image-wrap')).toBeNull()
  expect(view.state.doc.toString()).toBe(doc)
  expect(errors).toEqual([])
})

it('retains image end-boundary behavior for unlabeled and inline images', () => {
  for (const doc of ['![Caption](image.png)\n\nTail', 'Prose ![Caption](image.png){#fig:literal} continues\n\nTail']) {
    const { view, errors } = editor(doc)
    const anchor = doc.indexOf(')') + 1
    view.dispatch({ selection: { anchor } })
    expect(view.dom.querySelectorAll('.omd-image-wrap')).toHaveLength(1)
    view.dispatch({ selection: { anchor: anchor - 1 } })
    expect(view.dom.querySelector('.omd-image-wrap')).toBeNull()
    expect(view.state.doc.toString()).toBe(doc)
    expect(errors).toEqual([])
  }
})
