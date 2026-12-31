import { prepareWordDocument, renderWordDocument, type WordTypography, type PrintSetup } from '@omd/engine'
import type { EditorView } from '@codemirror/view'
import type { DesktopServices } from './desktopServices'
import { exportSaveOptions } from './exportPath'
import { MAX_DOCX_BYTES } from './constants'
import { wordAssets } from './wordAssets'
import { t } from './i18n'

let exporting = false

export async function exportWord(services: DesktopServices, view: EditorView | null, sourcePath: string | null, typography: WordTypography, page: PrintSetup): Promise<void> {
  if (!view) return
  if (exporting) { services.notifyWarning?.(t('export.busy')); return }
  exporting = true
  const state = view.state
  const controller = new AbortController()
  let stop: (() => void) | undefined
  try {
    if (!services.pickDocxExportTarget || !services.writeDocxExport) throw new Error(t('error.export.desktopOnly'))
    const target = await services.pickDocxExportTarget(exportSaveOptions('docx', sourcePath).defaultPath)
    if (!target) return
    stop = services.notifyProgress?.(t('export.progress'), () => controller.abort())
    await new Promise<void>(resolve => setTimeout(resolve, 0))
    const model = await prepareWordDocument(state, typography, page, controller.signal)
    const assets = await wordAssets(model, sourcePath, controller.signal)
    const bytes = await renderWordDocument(model, assets, controller.signal)
    controller.signal.throwIfAborted()
    if (bytes.byteLength > MAX_DOCX_BYTES) throw new Error(t('export.word.tooLarge'))
    await services.writeDocxExport(target.targetId, bytesBase64(bytes))
    stop?.(); stop = undefined
    services.notifySuccess?.(t('notify.exportCompleted', { name: target.fileName }))
    if (model.warnings.length) services.notifyWarning?.(model.warnings.join('\n'))
  } catch (error) {
    stop?.(); stop = undefined
    if (controller.signal.aborted) services.notifySuccess?.(t('export.cancelled'))
    else services.reportError(`${t('error.export.failed')}: ${error instanceof Error ? error.message : String(error)}`)
  } finally { stop?.(); exporting = false }
}

function bytesBase64(bytes: Uint8Array): string {
  const chunks: string[] = []
  const CHUNK_BYTES = 8192
  for (let offset = 0; offset < bytes.length; offset += CHUNK_BYTES) chunks.push(String.fromCharCode(...bytes.subarray(offset, offset + CHUNK_BYTES)))
  return btoa(chunks.join(''))
}
