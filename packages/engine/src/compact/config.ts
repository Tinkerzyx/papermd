import { Compartment, Facet, StateEffect, StateField, type EditorState } from "@codemirror/state"

const compactPreference = Facet.define<boolean, boolean>({ combine: values => values[0] ?? false })
export const compactModeCompartment = new Compartment()

/** Embedders opt in; the desktop persists its own default-on preference. */
export function compactModeEnabled(state: EditorState): boolean {
  return state.facet(compactPreference)
}

export function compactModeConfiguration(on: boolean) {
  return compactPreference.of(on)
}

export function setCompactMode(on: boolean): StateEffect<unknown> {
  return compactModeCompartment.reconfigure(compactModeConfiguration(on))
}

/** Allows structural commands to enter an existing, otherwise folded separator. */
export const enterCompactInput = StateEffect.define<number>()

function emptyCaretLine(state: EditorState): number | null {
  if (!state.selection.main.empty) return null
  const line = state.doc.lineAt(state.selection.main.head)
  return line.text.trim() ? null : line.from
}

export const compactInputLine = StateField.define<number | null>({
  create: emptyCaretLine,
  update(value, tr) {
    const line = emptyCaretLine(tr.state)
    if (line === null) return null
    if (tr.docChanged || tr.effects.some(effect => effect.is(enterCompactInput) && effect.value === line)) return line
    return value !== null && tr.changes.mapPos(value) === line ? line : null
  },
})
