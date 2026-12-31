import { BlockType, type EditorView } from "@codemirror/view"

const READING_INSET = 16
const SETTLE_FRAMES = 5
const SCROLL_TOLERANCE = 0.75

/**
 * Track a visible character through wrapping, or a proportional point inside
 * a figure, equation or table. Do not move the selection or retain the whole
 * document once the viewport settles.
 */
export function trackZoomReadingPosition(getView: () => EditorView | null, onFinish: () => void) {
  const active = getView()
  if (!active?.scrollDOM?.clientHeight || !active.dom.isConnected) return null
  const view = active
  const scroller = view.scrollDOM
  const { doc, selection } = view.state
  const box = scroller.getBoundingClientRect()
  const content = view.contentDOM.getBoundingClientRect()
  const x = Math.max(box.left, content.left) + Math.min(box.width, content.width) / 3
  const y = box.top + Math.min(READING_INSET, box.height / 4)
  const block = view.lineBlockAtHeight(y - view.documentTop)
  const fraction = block.height ? (y - view.documentTop - block.top) / block.height : 0
  const image = Array.from(view.contentDOM.querySelectorAll(".omd-image")).find(element => {
    const bounds = element.getBoundingClientRect()
    return bounds.top <= y && y < bounds.bottom
  })
  const imageBox = image?.getBoundingClientRect()
  const imageFraction = imageBox?.height ? (y - imageBox.top) / imageBox.height : 0
  const useBlock = image !== undefined || block.type === BlockType.WidgetRange
  const position = useBlock ? block.from : view.posAtCoords({ x, y }, false)
  const rect = useBlock ? null : view.coordsAtPos(position, 1)
  const character = rect && rect.bottom >= box.top && rect.top <= box.bottom
  const offset = (character ? rect.top : y) - box.top
  const atStart = scroller.scrollTop <= SCROLL_TOLERANCE
  const atEnd = scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop <= SCROLL_TOLERANCE
  let frame = 0
  let stopped = false
  let remaining = 0

  function stop() {
    if (stopped) return
    stopped = true
    onFinish()
    cancelAnimationFrame(frame)
    window.removeEventListener("resize", onResize)
    window.removeEventListener("wheel", stop, true)
    window.removeEventListener("pointerdown", stop, true)
    window.removeEventListener("touchstart", stop, true)
    window.removeEventListener("keydown", onKey, true)
  }

  function onKey(event: KeyboardEvent) {
    if (!event.metaKey && !event.ctrlKey && !["Control", "Meta", "Shift"].includes(event.key)) stop()
  }

  function current() {
    return !stopped && getView() === view && view.state.doc === doc &&
      view.state.selection.eq(selection) && view.dom.isConnected && scroller.clientHeight > 0
  }

  function targetScroll(editor: EditorView) {
    if (atStart) return 0
    if (atEnd) return scroller.scrollHeight - scroller.clientHeight
    // coordsAtPos flushes pending CodeMirror measurement (including its own
    // scroll anchor). lineBlockAt alone can still hold the previous geometry.
    const caret = editor.coordsAtPos(position, 1)
    const top = scroller.getBoundingClientRect().top
    // An inline image can finish resizing one frame ahead of the line map.
    // Use its live bounds so the same part of the figure stays in view.
    if (image?.isConnected) {
      const bounds = image.getBoundingClientRect()
      if (bounds.height) return scroller.scrollTop + bounds.top + imageFraction * bounds.height - top - offset
    }
    if (character && caret) return scroller.scrollTop + caret.top - top - offset
    // A large width change can put a character outside the mounted viewport.
    // Scroll to the estimated line first, then refine when it is mounted.
    const mapped = editor.lineBlockAt(position)
    return scroller.scrollTop + editor.documentTop + mapped.top + fraction * mapped.height - top - offset
  }

  function align() {
    if (!current()) return stop()
    const target = targetScroll(view)
    if (Math.abs(target - scroller.scrollTop) > SCROLL_TOLERANCE) scroller.scrollTop = target
  }

  function settle() {
    align()
    if (!stopped && --remaining > 0) frame = requestAnimationFrame(settle)
    else stop()
  }

  function onResize() {
    // WebKit can resize before the IPC promise resolves. Flush CodeMirror's
    // own scroll compensation first, then pin the reading point before paint.
    if (!current()) return stop()
    view.requestMeasure()
    align()
  }

  window.addEventListener("resize", onResize)
  window.addEventListener("wheel", stop, { capture: true, passive: true })
  window.addEventListener("pointerdown", stop, true)
  window.addEventListener("touchstart", stop, { capture: true, passive: true })
  window.addEventListener("keydown", onKey, true)
  return {
    stop,
    current,
    restore() {
      if (stopped) return
      remaining = SETTLE_FRAMES
      cancelAnimationFrame(frame)
      view.requestMeasure()
      frame = requestAnimationFrame(settle)
    },
  }
}
