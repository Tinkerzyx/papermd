import { EditorSelection, EditorState, type SelectionRange } from "@codemirror/state"
import { isLivePreview } from "../modes/livePreview"
import { compactInputLine, compactModeEnabled } from "./config"
import { isStructuralBlank } from "./semantics"

function visibleDestination(state: EditorState, head: number, direction: number, input: number | null): number {
  const line = state.doc.lineAt(head)
  if (state.field(compactInputLine, false) === line.from || !isStructuralBlank(state, line)) return head
  for (const step of [direction, -direction]) {
    for (let number = line.number + step; number > 0 && number <= state.doc.lines; number += step) {
      const next = state.doc.line(number)
      if (isStructuralBlank(state, next)) continue
      return step > 0 ? next.from : next.to
    }
  }
  return input ?? head
}

/** Keep source-backed selections, while excluding folded rows as individual caret stops. */
export const compactSelectionFilter = EditorState.transactionFilter.of(tr => {
  if (tr.docChanged) return tr
  const state = tr.state
  if (!compactModeEnabled(state) || state.field(isLivePreview, false) !== true) return tr
  let changed = false
  const ranges = tr.newSelection.ranges.map((range, index): SelectionRange => {
    if (!range.empty && range.from === 0 && range.to === state.doc.length) return range
    const old = tr.startState.selection.ranges[index] ?? tr.startState.selection.main
    const direction = range.head < old.head ? -1 : 1
    const head = visibleDestination(state, range.head, direction, tr.startState.field(compactInputLine, false) ?? null)
    if (head === range.head) return range
    changed = true
    return range.empty
      ? EditorSelection.cursor(head, range.assoc, range.bidiLevel ?? undefined, range.goalColumn)
      : EditorSelection.range(range.anchor, head, range.goalColumn, range.bidiLevel ?? undefined, range.assoc)
  })
  return changed ? [tr, { selection: EditorSelection.create(ranges, tr.newSelection.mainIndex), sequential: true }] : tr
})
