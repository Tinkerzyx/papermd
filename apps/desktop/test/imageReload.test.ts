import { expect, it, vi } from 'vitest'
import { createEditor, resetEditorDocument, type CreateEditorOptions } from '../src/Editor'
import { imageResolver } from '../../../packages/engine/src/decorations/widgets/image'
vi.mock('@tauri-apps/api/core', () => ({ convertFileSrc: (path: string) => `asset://localhost${path}` }))
it('changes local image cache identity on reload, keeps it stable during editing, and preserves source', () => {
  const doc = '![Caption](assets/chart.png){#fig:chart}\n\nTail'
  const options: CreateEditorOptions = { doc, tabId: 1, documentId: 1, getDocPath: () => '/notes/a.md', getDocumentId: () => 1, onDocumentUpdate: () => {}, onError: () => {} }
  const parent = document.createElement('div')
  document.body.append(parent)
  const view = createEditor(parent, options)
  const before = view.state.facet(imageResolver)('assets/chart.png')
  view.dispatch({ changes: { from: view.state.doc.length, insert: 'x' } })
  expect(view.state.facet(imageResolver)('assets/chart.png')).toBe(before)
  resetEditorDocument(view, options)
  const after = view.state.facet(imageResolver)('assets/chart.png')
  expect(after).not.toBe(before)
  expect(after).toContain('asset://localhost/notes/assets/chart.png?')
  expect(view.state.facet(imageResolver)('https://example.com/chart.png?signature=a')).toBe('https://example.com/chart.png?signature=a')
  expect(view.state.doc.toString()).toBe(doc)
  view.destroy(); parent.remove()
})

it('keeps asset queries/fragments and signed remote URLs intact while revising local loads', async () => {
  const { makeImageResolver, nextImageLoadRevision } = await import('../src/imageResolver')
  const revision = nextImageLoadRevision()
  const convert = vi.fn((path: string) => `asset://localhost${path}`)
  const resolve = makeImageResolver(() => '/notes/a.md', convert, revision)
  expect(resolve('asset://localhost/a.svg?mode=1#panel')).toBe(`asset://localhost/a.svg?mode=1&omd_image_revision=${revision}#panel`)
  expect(resolve('data:image/png;base64,AAA')).toBe('data:image/png;base64,AAA')
  expect(resolve('blob:example')).toBe('blob:example')
  expect(resolve('https://example.test/a.png?signature=x#view')).toBe('https://example.test/a.png?signature=x#view')
  const windows = makeImageResolver(() => 'C:\\notes\\a.md', convert, revision)
  expect(windows('assets/chart.png')).toContain('C:/notes/assets/chart.png?omd_image_revision=')
  expect(nextImageLoadRevision()).not.toBe(revision)
})
