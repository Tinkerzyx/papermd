import { INTERFACE_ZOOM_STEPS, STORAGE_KEY_INTERFACE_ZOOM } from "./constants"
import { errorMessage, type DesktopServices } from "./desktopServices"
import type { EditorRegistry } from "./editorRegistry"
import { t } from "./i18n"
import { trackZoomReadingPosition } from "./zoomReadingPosition"

const ACTUAL_SIZE = 100

/** A window-local controller, independent of document settings and their
 * autosave queue. The storage event shares successful changes across windows. */
export function createInterfaceZoom(
  services: Pick<DesktopServices, "setInterfaceZoom" | "reportError">,
  getView: EditorRegistry["getActiveView"],
) {
  const listeners = new Set<() => void>()
  let applied = ACTUAL_SIZE
  let requested = ACTUAL_SIZE
  let running = false
  let attached = false
  let save = false
  let reading: ReturnType<typeof trackZoomReadingPosition> = null

  function notify() {
    for (const listener of listeners) listener()
  }

  function load() {
    try {
      const stored = Number(localStorage.getItem(STORAGE_KEY_INTERFACE_ZOOM))
      select(INTERFACE_ZOOM_STEPS.includes(stored) ? stored : ACTUAL_SIZE, false)
    } catch (error) {
      services.reportError(errorMessage(t("error.saveInterfaceZoom"), error))
    }
  }

  function onStorage(event: StorageEvent) {
    if (event.key === STORAGE_KEY_INTERFACE_ZOOM || event.key === null) load()
  }

  function select(percent: number, persist = true) {
    if (!attached || !INTERFACE_ZOOM_STEPS.includes(percent) || requested === percent) return
    requested = percent
    save = persist
    notify()
    if (!running) void apply()
  }

  async function apply() {
    running = true
    if (!reading?.current()) {
      reading?.stop()
      reading = trackZoomReadingPosition(getView, () => { reading = null })
    }
    // Serialize host calls and skip superseded steps on key repeat. A stale
    // acknowledgement must never overwrite a subsequent reset or remote change.
    try {
      while (attached && requested !== applied) {
        const target = requested
        try {
          if (!services.setInterfaceZoom) throw new Error("WebView zoom unavailable")
          await services.setInterfaceZoom(target)
          applied = target
        } catch (error) {
          if (!attached || requested !== target) continue
          requested = applied
          save = false
          notify()
          services.reportError(errorMessage(t("error.interfaceZoom"), error))
        }
      }
      if (!attached) return
      reading?.restore()
      if (save) {
        try {
          localStorage.setItem(STORAGE_KEY_INTERFACE_ZOOM, String(applied))
        } catch (error) {
          services.reportError(errorMessage(t("error.saveInterfaceZoom"), error))
        }
      }
    } finally {
      running = false
    }
  }

  return {
    attach() {
      attached = true
      window.addEventListener("storage", onStorage)
      load()
      return () => {
        attached = false
        reading?.stop()
        window.removeEventListener("storage", onStorage)
      }
    },
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    percent: () => requested,
    select,
    step(direction: -1 | 1) {
      const next = INTERFACE_ZOOM_STEPS[INTERFACE_ZOOM_STEPS.indexOf(requested) + direction]
      if (next !== undefined) select(next)
    },
    reset: () => select(ACTUAL_SIZE),
  }
}
export type InterfaceZoom = ReturnType<typeof createInterfaceZoom>
