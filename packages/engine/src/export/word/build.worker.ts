import { writeWordDocument } from './write'
import type { WordAsset, WordDocumentModel } from './model'

self.onmessage = async (event: MessageEvent<{ model: WordDocumentModel; assets: readonly WordAsset[] }>) => {
  try {
    const bytes = await writeWordDocument(event.data.model, event.data.assets)
    self.postMessage({ bytes }, { transfer: [bytes.buffer] })
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) })
  }
}
