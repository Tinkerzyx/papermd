import { Compartment, Facet, type EditorState } from "@codemirror/state"

const locked = Facet.define<boolean, boolean>({ combine: values => values.some(Boolean) })
const alignment = new Compartment()

export function tableAlignmentPolicy(globalAlignment: boolean) {
  return alignment.of(locked.of(globalAlignment))
}

export function setTableAlignmentLocked(globalAlignment: boolean) {
  return alignment.reconfigure(locked.of(globalAlignment))
}

export function tableAlignmentLocked(state: EditorState): boolean {
  // Standalone widget mounts can supply a minimal read-only state without facets.
  return state.facet?.(locked) ?? false
}
