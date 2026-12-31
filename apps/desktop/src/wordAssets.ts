import type { WordAsset, WordDocumentModel } from '@omd/engine'
import type { CellNode } from '@omd/engine'
import { blobToDataUrl, EXPORT_IMAGE_FETCH_TIMEOUT_MS, EXPORT_MAX_IMAGE_BYTES, EXPORT_MAX_TOTAL_IMAGE_BYTES, makeExportImageResolver } from './exportImages'

const MAX_WORD_IMAGE_PIXELS = 64_000_000

/** Embed authorized images; SVG is decoded to PNG without changing document source. */
export async function wordAssets(model: WordDocumentModel, sourcePath: string | null, signal: AbortSignal): Promise<WordAsset[]> {
  const sources = new Set<string>()
  const inline = (nodes: readonly CellNode[]) => {
    for (const node of nodes) if (node.type === 'image') sources.add(node.src)
    else if ('children' in node) inline(node.children)
  }
  for (const block of model.blocks) {
    if (block.kind === 'image') sources.add(block.src)
    if (block.kind === 'paragraph') inline(block.content)
    if (block.kind === 'table') block.rows.forEach(row => row.forEach(cell => inline(cell.content)))
  }
  const resolve = makeExportImageResolver(() => sourcePath, signal)
  const assets: WordAsset[] = []
  let total = 0
  for (const src of sources) {
    signal.throwIfAborted()
    const url = await resolve(src)
    const controller = new AbortController()
    const abort = () => controller.abort()
    signal.addEventListener('abort', abort, { once: true })
    const timer = setTimeout(abort, EXPORT_IMAGE_FETCH_TIMEOUT_MS)
    try {
      const remote = /^https?:/i.test(url)
      const response = remote || url.startsWith('data:') ? null : await fetch(url, { signal: controller.signal, cache: 'no-store' })
      if (response && !response.ok) throw new Error(`Cannot read image: ${src}`)
      // Data URLs are already authorized image bytes. Decoding them avoids adding
      // data:/blob: to connect-src or blob: to img-src in the packaged application.
      const blob = remote ? null : response ? await response.blob() : dataUrlBlob(url)
      if (blob && (!blob.type.startsWith('image/') || blob.size > EXPORT_MAX_IMAGE_BYTES)) throw new Error(`Unsupported or oversized image: ${src}`)
      const image = new Image()
      // Remote embedding uses the existing image policy and requires CORS.
      // It does not grant a general-purpose remote connect-src origin.
      if (remote) image.crossOrigin = 'anonymous'
      image.src = blob && !url.startsWith('data:') ? await blobToDataUrl(blob, src) : url
      await decodeImage(image, controller.signal)
      signal.throwIfAborted()
      const widthPt = image.naturalWidth * 0.75, heightPt = image.naturalHeight * 0.75
      if (!widthPt || !heightPt || image.naturalWidth * image.naturalHeight > MAX_WORD_IMAGE_PIXELS) throw new Error(`Invalid image dimensions: ${src}`)
      const types = new Map<string, WordAsset['type']>([['image/png', 'png'], ['image/jpeg', 'jpg'], ['image/gif', 'gif'], ['image/bmp', 'bmp']])
      const type = blob ? types.get(blob.type) : undefined
      let data: Uint8Array
      if (type && blob) data = new Uint8Array(await blob.arrayBuffer())
      else {
        const canvas = document.createElement('canvas')
        canvas.width = image.naturalWidth; canvas.height = image.naturalHeight
        const context = canvas.getContext('2d')
        if (!context) throw new Error('Image conversion unavailable')
        context.drawImage(image, 0, 0)
        const png = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error(`Cannot convert image: ${src}`)), 'image/png'))
        data = new Uint8Array(await png.arrayBuffer())
      }
      if (data.byteLength > EXPORT_MAX_IMAGE_BYTES) throw new Error(`Image exceeds the export size limit: ${src}`)
      controller.signal.throwIfAborted()
      total += data.byteLength
      if (total > EXPORT_MAX_TOTAL_IMAGE_BYTES) throw new Error('Document images exceed the export size limit')
      assets.push({ src, data, type: type ?? 'png', widthPt, heightPt })
    } finally { clearTimeout(timer); signal.removeEventListener('abort', abort) }
  }
  return assets
}

async function decodeImage(image: HTMLImageElement, signal: AbortSignal): Promise<void> {
  signal.throwIfAborted()
  let abort: () => void = () => {}
  const interrupted = new Promise<never>((_resolve, reject) => {
    abort = () => { image.src = ''; reject(new Error('Image loading was cancelled or timed out')) }
    signal.addEventListener('abort', abort, { once: true })
  })
  try { await Promise.race([image.decode(), interrupted]) }
  finally { signal.removeEventListener('abort', abort) }
}

function dataUrlBlob(url: string): Blob {
  const comma = url.indexOf(','), metadata = url.slice(5, comma)
  if (comma < 0) throw new Error('Invalid image data URL')
  const payload = decodeURIComponent(url.slice(comma + 1))
  const bytes = /;base64(?:;|$)/i.test(metadata) ? Uint8Array.from(atob(payload), c => c.charCodeAt(0)) : new TextEncoder().encode(payload)
  return new Blob([bytes], { type: metadata.split(';')[0] })
}
