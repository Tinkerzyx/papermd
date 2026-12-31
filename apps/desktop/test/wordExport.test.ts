import { beforeEach, expect, it, vi } from 'vitest'
import { EditorState } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import { DEFAULT_PRINT_SETUP, prepareWordDocument, renderWordDocument, type WordDocumentModel } from '@omd/engine'
import { exportWord } from '../src/wordExport'
import { wordTypography } from '../src/wordTypography'
import { DEFAULT_SETTINGS } from '../src/settings'
import type { DesktopServices } from '../src/desktopServices'

vi.mock('@omd/engine', async original => ({
  ...await original<typeof import('@omd/engine')>(),
  prepareWordDocument: vi.fn(), renderWordDocument: vi.fn(),
}))
vi.mock('../src/wordAssets', () => ({ wordAssets: vi.fn().mockResolvedValue([]) }))

const typography = wordTypography(DEFAULT_SETTINGS)
const model: WordDocumentModel = { blocks: [], targets: {}, typography, page: DEFAULT_PRINT_SETUP, chapterDepth: 1,
  headingStarts: [1, 1, 1, 1, 1, 1], numberedChapters: false, footnotes: {}, warnings: [] }
const bytes = new Uint8Array([80, 75, 3, 4])
function setup(overrides: Partial<DesktopServices> = {}) {
  const current = { state: EditorState.create({ doc: 'original document' }) }
  const view = { get state() { return current.state } } as EditorView
  const services = {
    pickDocxExportTarget: vi.fn().mockResolvedValue({ targetId: 'native-opaque-id', fileName: 'paper.docx' }),
    writeDocxExport: vi.fn().mockResolvedValue(undefined),
    reportError: vi.fn(), notifySuccess: vi.fn(), notifyWarning: vi.fn(),
    notifyProgress: vi.fn().mockReturnValue(vi.fn()), ...overrides,
  } as unknown as DesktopServices
  return { view, current, services, run: () => exportWord(services, view, '/papers/paper.md', typography, DEFAULT_PRINT_SETUP) }
}
beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(prepareWordDocument).mockResolvedValue(model)
  vi.mocked(renderWordDocument).mockResolvedValue(bytes)
})

it('cancels the native picker without rendering or writing', async () => {
  const { services, run } = setup({ pickDocxExportTarget: vi.fn().mockResolvedValue(null) })
  await run()
  expect(prepareWordDocument).not.toHaveBeenCalled()
  expect(services.writeDocxExport).not.toHaveBeenCalled()
  expect(services.reportError).not.toHaveBeenCalled()
})

it('exports the captured source through the opaque target even when editing continues during the picker', async () => {
  let resolvePicker!: (value: { targetId: string; fileName: string }) => void
  const picker = new Promise<{ targetId: string; fileName: string }>(resolve => { resolvePicker = resolve })
  const { view, current, services, run } = setup({ pickDocxExportTarget: vi.fn().mockReturnValue(picker) })
  const captured = view.state
  const exporting = run()
  current.state = view.state.update({ changes: { from: 0, to: view.state.doc.length, insert: 'newer text' } }).state
  await run()
  expect(services.notifyWarning).toHaveBeenCalledOnce()
  resolvePicker({ targetId: 'native-opaque-id', fileName: 'paper.docx' })
  await exporting
  expect(prepareWordDocument).toHaveBeenCalledWith(captured, typography, DEFAULT_PRINT_SETUP, expect.any(AbortSignal))
  expect(services.writeDocxExport).toHaveBeenCalledWith('native-opaque-id', 'UEsDBA==')
  expect(view.state.doc.toString()).toBe('newer text')
})

it('does not write a cancelled render and releases the single-flight lock', async () => {
  const { services, run } = setup({ notifyProgress: vi.fn((_message, cancel) => { cancel?.(); return vi.fn() }) })
  await run()
  expect(services.writeDocxExport).not.toHaveBeenCalled()
  expect(services.reportError).not.toHaveBeenCalled()
  const next = setup()
  await next.run()
  expect(next.services.writeDocxExport).toHaveBeenCalledOnce()
})

it('reports a failed native write without claiming export success', async () => {
  const { services, run } = setup({ writeDocxExport: vi.fn().mockRejectedValue(new Error('Disk full')) })
  await run()
  expect(services.reportError).toHaveBeenCalledWith(expect.stringContaining('Disk full'))
  expect(services.notifySuccess).not.toHaveBeenCalled()
})
