import { ViewPlugin, type EditorView, type ViewUpdate } from "@codemirror/view"
import { mathContexts } from "./dom"
import { mathCommands, prepareMath } from "./model"
import { renderMathMarkup } from "./renderer"

const FADE_MS = 160
const VIEWPORT_GAP_PX = 12
const ANCHOR_GAP_PX = 12
const PADDING_X_PX = 18
const PADDING_Y_PX = 14
const TAIL_INSET_PX = 24

/** One transient preview per editor; no full-document work on hover or typing. */
export const equationReferencePreview = ViewPlugin.fromClass(class {
  private bubble: HTMLDivElement | null = null
  private anchor: HTMLElement | null = null
  private fading: HTMLElement | null = null
  private generation = 0
  private timer: ReturnType<typeof setTimeout> | undefined
  constructor(private view: EditorView) {
    view.dom.addEventListener("pointerover", this.over)
    view.dom.addEventListener("pointerout", this.out)
    view.dom.addEventListener("keydown", this.key)
    view.dom.addEventListener("pointerdown", this.dismiss)
    view.scrollDOM.addEventListener("scroll", this.dismiss)
    window.addEventListener("resize", this.dismiss)
    window.addEventListener("blur", this.dismiss)
  }
  update(update: ViewUpdate) {
    if (update.docChanged || update.selectionSet || update.transactions.some(tr => tr.reconfigured)) this.hide()
  }
  private over = (event: PointerEvent) => {
    const anchor = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-equation-ref]") : null
    if (!anchor || (anchor.dataset.tableRef === "true" || anchor.dataset.figureRef === "true") || anchor === this.anchor) return
    void this.show(anchor)
  }
  private out = (event: PointerEvent) => {
    if (!this.anchor || !(event.target instanceof Node) || !this.anchor.contains(event.target)) return
    if (event.relatedTarget instanceof Node && this.anchor.contains(event.relatedTarget)) return
    this.hide()
  }
  private key = (event: KeyboardEvent) => { if (event.key === "Escape") this.hide() }
  private dismiss = () => this.hide()
  private async show(anchor: HTMLElement) {
    this.hide(true)
    const context = mathContexts.get(this.view)
    const label = anchor.dataset.equationRef ?? ""
    const equation = context?.snapshot.targets[label]
    if (!context || context.pending || !equation || context.snapshot.duplicates.includes(label)) return
    const version = context.revision
    const generation = ++this.generation
    this.anchor = anchor
    const bubble = document.createElement("div")
    bubble.className = "omd-equation-preview"
    bubble.setAttribute("role", "tooltip")
    bubble.setAttribute("aria-label", `Equation ${equation.number ?? label}`)
    const content = document.createElement("div")
    content.className = "omd-equation-preview-content"
    bubble.appendChild(content)
    document.body.appendChild(bubble)
    this.bubble = bubble
    try {
      const tags = mathCommands(equation.tex).filter(command => command.name === "tag" || command.name === "tag*")
      let tex = equation.tex
      for (const tag of [...tags].reverse()) tex = tex.slice(0, tag.from) + tex.slice(tag.to)
      const prepared = prepareMath(tex, true, context.snapshot)
      const number = equation.number === null ? null : tags.some(tag => tag.name === "tag*") ? equation.number : `(${equation.number})`
      // Render independently so MathJax's full-width tag layout cannot add hidden spacing.
      const [formulaHtml, numberHtml] = await Promise.all([
        renderMathMarkup(prepared.tex, true),
        number === null ? Promise.resolve("") : renderMathMarkup(`\\text{${number}}`, false),
      ])
      if (generation !== this.generation || !anchor.isConnected || context.revision !== version
        || mathContexts.get(this.view)?.pending) return
      content.innerHTML = `<div class="omd-equation-preview-formula">${formulaHtml}</div>`
        + (numberHtml ? `<div class="omd-equation-preview-number">${numberHtml}</div>` : "")
      if (prepared.diagnostics.length) bubble.title = prepared.diagnostics.join("\n")
      this.position(bubble, anchor)
      bubble.classList.add("is-visible")
    } catch (error) {
      if (generation !== this.generation) return
      content.textContent = equation.tex
      bubble.dataset.mathError = error instanceof Error ? error.message : String(error)
      bubble.title = bubble.dataset.mathError
      this.position(bubble, anchor)
      bubble.classList.add("is-visible")
    }
  }
  private position(bubble: HTMLElement, anchor: HTMLElement) {
    const reference = anchor.getBoundingClientRect()
    const content = bubble.querySelector<HTMLElement>(".omd-equation-preview-content")!
    // Flex intrinsic width is formula width + the explicit gap + number width.
    const natural = content.getBoundingClientRect()
    const availableWidth = Math.max(1, window.innerWidth - 2 * VIEWPORT_GAP_PX - 2 * PADDING_X_PX)
    const availableHeight = Math.max(1, Math.max(reference.top - ANCHOR_GAP_PX - VIEWPORT_GAP_PX,
      window.innerHeight - reference.bottom - ANCHOR_GAP_PX - VIEWPORT_GAP_PX) - 2 * PADDING_Y_PX)
    const scale = Math.min(1, availableWidth / Math.max(1, natural.width), availableHeight / Math.max(1, natural.height))
    const width = (natural.width > availableWidth ? availableWidth : natural.width * scale) + 2 * PADDING_X_PX
    const height = natural.height * scale + 2 * PADDING_Y_PX
    bubble.style.width = `${width}px`
    bubble.style.height = `${height}px`
    content.style.transform = `translateX(-50%) scale(${scale})`
    const below = reference.bottom + ANCHOR_GAP_PX
    const top = below + height <= window.innerHeight - VIEWPORT_GAP_PX ? below
      : Math.max(VIEWPORT_GAP_PX, reference.top - ANCHOR_GAP_PX - height)
    const anchorCenter = reference.left + reference.width / 2
    const offset = Math.max(0, width / 2 - TAIL_INSET_PX)
    const center = anchorCenter + Math.max(-offset, Math.min(offset, window.innerWidth / 2 - anchorCenter))
    const left = Math.max(VIEWPORT_GAP_PX, Math.min(center - width / 2,
      window.innerWidth - width - VIEWPORT_GAP_PX))
    bubble.style.top = `${top}px`
    bubble.style.left = `${left}px`
    bubble.style.setProperty("--omd-preview-tail", `${Math.max(14, Math.min(width - 14, reference.left + reference.width / 2 - left))}px`)
    bubble.classList.toggle("is-above", top < reference.top)
  }
  private hide(immediate = false) {
    this.generation++
    this.anchor = null
    if (this.timer !== undefined) { clearTimeout(this.timer); this.timer = undefined }
    this.fading?.remove()
    this.fading = null
    const bubble = this.bubble
    this.bubble = null
    if (!bubble) return
    bubble.classList.remove("is-visible")
    if (immediate) bubble.remove()
    else {
      this.fading = bubble
      this.timer = setTimeout(() => { bubble.remove(); this.fading = null; this.timer = undefined }, FADE_MS)
    }
  }
  destroy() {
    this.hide(true)
    this.view.dom.removeEventListener("pointerover", this.over)
    this.view.dom.removeEventListener("pointerout", this.out)
    this.view.dom.removeEventListener("keydown", this.key)
    this.view.dom.removeEventListener("pointerdown", this.dismiss)
    this.view.scrollDOM.removeEventListener("scroll", this.dismiss)
    window.removeEventListener("resize", this.dismiss)
    window.removeEventListener("blur", this.dismiss)
  }
})
