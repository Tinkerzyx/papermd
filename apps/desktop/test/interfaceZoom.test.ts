import { afterEach, describe, expect, it, vi } from "vitest"
import { INTERFACE_ZOOM_STEPS, STORAGE_KEY_INTERFACE_ZOOM } from "../src/constants"
import { createInterfaceZoom } from "../src/interfaceZoom"
import { formatBinding } from "../src/platform"
import { matchesWindowShortcut, WINDOW_SHORTCUTS } from "../src/shortcuts"
import { APP_MENU_TREE } from "../src/menuTree"
import { MENU_TO_COMMAND } from "../src/commands"

describe("interface zoom controls", () => {
  it("supports both equal and plus, minus, reset and modifier guards", () => {
    const match = (key: string, modifiers: KeyboardEventInit = {}) =>
      WINDOW_SHORTCUTS.find(shortcut => matchesWindowShortcut(shortcut,
        new KeyboardEvent("keydown", { key, metaKey: true, ...modifiers })))?.id
    expect(match("=")).toBe("zoom-in")
    expect(match("=", { shiftKey: true })).toBe("zoom-in")
    expect(match("+", { shiftKey: true })).toBe("zoom-in")
    expect(match("+", { metaKey: false, ctrlKey: true })).toBe("zoom-in")
    expect(match("-")).toBe("zoom-out")
    expect(match("0")).toBe("zoom-reset")
    expect(match("=", { altKey: true })).toBeUndefined()
    expect(match("-", { metaKey: false })).toBeUndefined()
    expect(match("0", { shiftKey: true })).toBeUndefined()
    expect(formatBinding("Mod+-", "macos")).toBe("⌘-")
    expect(formatBinding("Mod+-", "windows")).toBe("Ctrl+-")
  })

  it("places all three actions in View, separate from window maximization", () => {
    const entries = APP_MENU_TREE.find(section => section.labelKey === "menu.view")?.entries
    for (const id of ["zoom-in", "zoom-out", "zoom-reset"]) {
      expect(entries?.some(entry => entry.id === id)).toBe(true)
      expect(MENU_TO_COMMAND[id]).toBe(id)
    }
  })
})

describe("zoom persistence and host ordering", () => {
  const detach: Array<() => void> = []
  afterEach(() => {
    for (const dispose of detach.splice(0)) dispose()
    localStorage.removeItem(STORAGE_KEY_INTERFACE_ZOOM)
  })

  function start(setInterfaceZoom = vi.fn(async (_value: number) => {})) {
    const reportError = vi.fn()
    const zoom = createInterfaceZoom({ setInterfaceZoom, reportError }, () => null)
    detach.push(zoom.attach())
    return { zoom, reportError, setInterfaceZoom }
  }

  it("ignores invalid persisted zoom, clamps both ends and resets", async () => {
    localStorage.setItem(STORAGE_KEY_INTERFACE_ZOOM, "NaN")
    const { zoom, setInterfaceZoom } = start()
    expect(zoom.percent()).toBe(100)
    zoom.select(999)
    zoom.reset()
    expect(setInterfaceZoom).not.toHaveBeenCalled()
    INTERFACE_ZOOM_STEPS.forEach(() => zoom.step(-1))
    expect(zoom.percent()).toBe(75)
    INTERFACE_ZOOM_STEPS.forEach(() => zoom.step(1))
    expect(zoom.percent()).toBe(200)
    await vi.waitFor(() => expect(localStorage.getItem(STORAGE_KEY_INTERFACE_ZOOM)).toBe("200"))
    zoom.reset()
    await vi.waitFor(() => expect(localStorage.getItem(STORAGE_KEY_INTERFACE_ZOOM)).toBe("100"))
  })

  it("loads the previous zoom, follows sibling windows, and releases listeners", async () => {
    localStorage.setItem(STORAGE_KEY_INTERFACE_ZOOM, "125")
    const { zoom, setInterfaceZoom } = start()
    expect(setInterfaceZoom).toHaveBeenCalledWith(125)
    localStorage.setItem(STORAGE_KEY_INTERFACE_ZOOM, "90")
    window.dispatchEvent(new StorageEvent("storage", { key: STORAGE_KEY_INTERFACE_ZOOM }))
    await vi.waitFor(() => expect(setInterfaceZoom).toHaveBeenLastCalledWith(90))
    expect(zoom.percent()).toBe(90)
    detach.pop()?.()
    localStorage.setItem(STORAGE_KEY_INTERFACE_ZOOM, "135")
    window.dispatchEvent(new StorageEvent("storage", { key: STORAGE_KEY_INTERFACE_ZOOM }))
    expect(zoom.percent()).toBe(90)
  })

  it("coalesces rapid steps while the native request is pending", async () => {
    let release!: () => void
    const first = new Promise<void>(resolve => { release = resolve })
    const apply = vi.fn(async (_value: number) => {}).mockReturnValueOnce(first)
    const { zoom } = start(apply)
    zoom.step(1)
    zoom.step(1)
    zoom.step(1)
    expect(apply.mock.calls).toEqual([[110]])
    expect(localStorage.getItem(STORAGE_KEY_INTERFACE_ZOOM)).toBeNull()
    release()
    await vi.waitFor(() => expect(localStorage.getItem(STORAGE_KEY_INTERFACE_ZOOM)).toBe("125"))
    expect(apply.mock.calls).toEqual([[110], [125]])
  })

  it("never persists a failed change, and can retry", async () => {
    const apply = vi.fn(async (_value: number) => {}).mockRejectedValueOnce(new Error("unavailable"))
    const { zoom, reportError } = start(apply)
    zoom.step(-1)
    await vi.waitFor(() => expect(reportError).toHaveBeenCalledOnce())
    expect(zoom.percent()).toBe(100)
    expect(localStorage.getItem(STORAGE_KEY_INTERFACE_ZOOM)).toBeNull()
    zoom.step(-1)
    await vi.waitFor(() => expect(localStorage.getItem(STORAGE_KEY_INTERFACE_ZOOM)).toBe("90"))
  })
})
