import { ViewPlugin, type EditorView, type ViewUpdate } from '@codemirror/view'
import { mathContexts } from '../math/dom'
import { imageResolver } from '../decorations/widgets/image'

const FADE_MS = 160
/** Figure previews use the same host resolver as ordinary images, with bounded viewport sizing. */
export const figureReferencePreview = ViewPlugin.fromClass(class {
  private bubble: HTMLElement | null = null
  private fading: HTMLElement | null = null
  private timer: ReturnType<typeof setTimeout> | undefined
  private anchor: HTMLElement | null = null
  private generation = 0
  constructor(private view: EditorView) {
    view.dom.addEventListener('pointerover', this.over)
    view.dom.addEventListener('pointerout', this.out)
    view.dom.addEventListener('pointerdown', this.dismiss)
    view.dom.addEventListener('keydown', this.key)
    view.scrollDOM.addEventListener('wheel', this.dismiss, { passive: true })
    window.addEventListener('resize', this.dismiss)
  }
  update(update: ViewUpdate) { if (update.docChanged || update.selectionSet || update.transactions.some(t => t.reconfigured)) this.hide() }
  private over = (event: PointerEvent) => {
    const anchor = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-figure-ref]') : null
    if (!anchor || this.anchor === anchor) return
    this.hide(true)
    const context = mathContexts.get(this.view), label = anchor.dataset.equationRef ?? ''
    const figure = context?.snapshot.figures?.targets[label]
    if (!figure || context?.pending || context?.snapshot.figures?.duplicates.includes(label)) return
    this.anchor = anchor
    const generation = ++this.generation
    const bubble = document.createElement('div')
    bubble.className = 'omd-figure-preview'
    bubble.setAttribute('role', 'tooltip')
    const img = document.createElement('img'), caption = document.createElement('div')
    img.alt = figure.caption.title
    caption.textContent = `${figure.captionPrefix}${figure.caption.title}${figure.captionSuffix}`
    bubble.append(img, caption)
    this.bubble = bubble
    document.body.appendChild(bubble)
    const show = () => {
      if (generation !== this.generation || !anchor.isConnected || mathContexts.get(this.view)?.pending) return
      const ref = anchor.getBoundingClientRect(), box = bubble.getBoundingClientRect()
      bubble.style.left = `${Math.max(12, Math.min(ref.left, innerWidth - box.width - 12))}px`
      bubble.style.top = `${ref.bottom + box.height + 12 < innerHeight ? ref.bottom + 12 : Math.max(12, ref.top - box.height - 12)}px`
      bubble.classList.add('is-visible')
    }
    img.onload = show
    img.onerror = () => { img.remove(); caption.textContent = `Image unavailable: ${figure.caption.title}`; show() }
    try { img.src = this.view.state.facet(imageResolver)(figure.src) }
    catch (error) { img.remove(); caption.textContent = error instanceof Error ? error.message : String(error); show() }
  }
  private out = (event: PointerEvent) => {
    if (this.anchor && event.target instanceof Node && this.anchor.contains(event.target)
      && !(event.relatedTarget instanceof Node && this.anchor.contains(event.relatedTarget))) this.hide()
  }
  private dismiss = () => this.hide()
  private key = (event: KeyboardEvent) => { if (event.key === 'Escape') this.hide() }
  private hide(immediate = false) {
    this.generation++; this.anchor = null
    if (this.timer !== undefined) { clearTimeout(this.timer); this.timer = undefined }
    this.fading?.remove(); this.fading = null
    const bubble = this.bubble; this.bubble = null
    if (!bubble) return
    bubble.classList.remove('is-visible')
    if (immediate) bubble.remove()
    else { this.fading = bubble; this.timer = setTimeout(() => { bubble.remove(); this.fading = null; this.timer = undefined }, FADE_MS) }
  }
  destroy() {
    this.hide(true)
    this.view.dom.removeEventListener('pointerover', this.over)
    this.view.dom.removeEventListener('pointerout', this.out)
    this.view.dom.removeEventListener('pointerdown', this.dismiss)
    this.view.dom.removeEventListener('keydown', this.key)
    this.view.scrollDOM.removeEventListener('wheel', this.dismiss)
    window.removeEventListener('resize', this.dismiss)
  }
})
