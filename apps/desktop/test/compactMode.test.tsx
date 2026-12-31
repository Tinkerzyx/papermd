import { afterEach, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { CompactModeButton } from "../src/CompactModeButton"
import { createEditor, resetEditorDocument, type CreateEditorOptions } from "../src/Editor"
import { compactModeEnabled, setCompactMode, setLivePreview } from "@omd/engine"
import { DEFAULT_SETTINGS, parseSettings, sanitizeSettings } from "../src/settings"
import { setLocale } from "../src/i18n"

afterEach(() => { cleanup(); document.body.replaceChildren() })

it("defaults on, preserves an explicit off preference, and survives settings serialization", () => {
  expect(DEFAULT_SETTINGS.compactMode).toBe(true)
  expect(sanitizeSettings({}).compactMode).toBe(true)
  expect(sanitizeSettings({ compactMode: "false" as never }).compactMode).toBe(true)
  const saved = parseSettings(JSON.stringify({ ...DEFAULT_SETTINGS, compactMode: false }))
  expect(saved.compactMode).toBe(false)
})

it("offers an accessible gap-vertical switch without stealing the editor selection", () => {
  setLocale("en")
  const change = vi.fn()
  const { rerender } = render(<CompactModeButton checked disabled={false} onChange={change} />)
  const button = screen.getByRole("switch", { name: "Compact mode" })
  expect(button.getAttribute("aria-checked")).toBe("true")
  expect(button.querySelector(".lucide-gap-vertical")).not.toBeNull()
  expect(fireEvent.mouseDown(button)).toBe(false)
  fireEvent.click(button)
  expect(change).toHaveBeenCalledWith(false)
  rerender(<CompactModeButton checked={false} disabled onChange={change} />)
  expect(button.getAttribute("aria-checked")).toBe("false")
  expect(button.hasAttribute("disabled")).toBe(true)
})

it("the real desktop editor honors compact configuration across mode changes and document resets", () => {
  const source = "First\n\nSecond"
  const options: CreateEditorOptions = { doc: source, compactMode: true, tabId: 1, documentId: 1, getDocPath: () => null, getDocumentId: () => 1, onDocumentUpdate: () => {}, onError: () => {} }
  const parent = document.body.appendChild(document.createElement("div"))
  const view = createEditor(parent, options)
  try {
    expect(compactModeEnabled(view.state)).toBe(true)
    const blanks = () => [...view.contentDOM.querySelectorAll(".cm-line")].filter(line => !line.textContent?.trim()).length
    expect(blanks()).toBe(0)
    view.dispatch(setLivePreview(false))
    expect(blanks()).toBe(1)
    view.dispatch(setLivePreview(true))
    view.dispatch({ effects: setCompactMode(false) })
    expect(blanks()).toBe(1)
    resetEditorDocument(view, { ...options, compactMode: false })
    expect(compactModeEnabled(view.state)).toBe(false)
    expect(blanks()).toBe(1)
    expect(view.state.doc.toString()).toBe(source)
  } finally { view.destroy() }
})
