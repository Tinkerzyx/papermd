import { afterEach, expect, it } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { EditorModeSwitch } from "../src/EditorModeSwitch"
import { createEditorRegistry } from "../src/editorRegistry"
import { createEditor } from "../src/Editor"
import { isLivePreview } from "@omd/engine"
import { setLocale } from "../src/i18n"

const registry = createEditorRegistry()
afterEach(() => { cleanup(); registry.destroyAll(); document.body.replaceChildren() })
it("selects modes with stateless plain buttons and preserves document text", () => {
  setLocale("en")
  const parent = document.createElement("div")
  document.body.appendChild(parent)
  const source = "# Heading\n\nBody"
  const view = createEditor(parent, { doc: source, tabId: 1, documentId: 1, getDocPath: () => null, getDocumentId: () => 1, onDocumentUpdate: () => {}, onError: () => {} })
  registry.add(1, view)
  registry.setActiveView(1)
  render(<EditorModeSwitch registry={registry} disabled={false} />)
  const sourceButton = screen.getByRole("button", { name: "Source mode" })
  const liveButton = screen.getByRole("button", { name: "Live preview" })
  expect(liveButton.hasAttribute("aria-checked")).toBe(false)
  fireEvent.click(sourceButton)
  expect(view.state.field(isLivePreview)).toBe(false)
  expect(sourceButton.hasAttribute("aria-checked")).toBe(false)
  fireEvent.click(liveButton)
  expect(view.state.field(isLivePreview)).toBe(true)
  fireEvent.click(liveButton)
  expect(view.state.field(isLivePreview)).toBe(true)
  expect(view.state.doc.toString()).toBe(source)
})
it("disables both choices without a document", () => {
  setLocale("en")
  render(<EditorModeSwitch registry={registry} disabled />)
  for (const button of screen.getAllByRole("button")) expect(button.hasAttribute("disabled")).toBe(true)
})
