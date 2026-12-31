import type { WordAsset, WordDocumentModel } from './model'

export async function renderWordDocument(model: WordDocumentModel, assets: readonly WordAsset[], signal?: AbortSignal): Promise<Uint8Array> {
  signal?.throwIfAborted()
  if (typeof Worker === 'undefined') return (await import('./write')).writeWordDocument(model, assets)
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./build.worker.ts', import.meta.url), { type: 'module' })
    const finish = () => { worker.terminate(); signal?.removeEventListener('abort', abort) }
    const abort = () => { finish(); reject(new DOMException('Export cancelled', 'AbortError')) }
    signal?.addEventListener('abort', abort, { once: true })
    worker.onmessage = (event: MessageEvent<{ bytes?: Uint8Array; error?: string }>) => {
      finish()
      if (event.data.bytes) resolve(event.data.bytes)
      else reject(new Error(event.data.error ?? 'DOCX generation failed'))
    }
    worker.onerror = error => { finish(); reject(new Error(error.message || 'DOCX export worker failed')) }
    worker.postMessage({ model, assets })
  })
}
