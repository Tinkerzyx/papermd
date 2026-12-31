import { EditorSelection, Transaction, type EditorState, type TransactionSpec } from "@codemirror/state"
import { isolateHistory } from "@codemirror/commands"
import type { EditorView } from "@codemirror/view"
import { viewInputControllers } from "../decorations/widgets/tableDomRegistry"
import { activeCellStart } from "../decorations/widgets/tableInputController"
import { mathContexts } from "../math/dom"
import { ADDITION_CLOSE, ADDITION_OPEN, REVISION_MARK_LENGTH, type Addition } from "./model"

export function acceptAdditionSpec(state: EditorState, additions: readonly Addition[], selectionSet = state.selection): TransactionSpec | null {
  if (state.readOnly) return null
  const targets = new Set<Addition>()
  for (const selection of selectionSet.ranges) {
    const containing = additions.filter(r => selection.empty
      ? r.from < selection.from && selection.to < r.to
      : r.from <= selection.from && selection.to <= r.to)
    const touched = selection.empty ? [] : additions.filter(r => r.from < selection.to && r.to > selection.from
      && (selection.from <= r.from && selection.to >= r.to || !containing.includes(r)))
    if (touched.length) for (const record of touched) targets.add(record)
    else {
      const closest = containing.reduce<Addition | null>((best, r) => !best || r.to - r.from < best.to - best.from ? r : best, null)
      if (closest) targets.add(closest)
    }
  }
  if (!targets.size) return null
  const removals: { from: number; to: number; insert: string }[] = []
  for (const r of targets) {
    if (state.sliceDoc(r.from, r.from + REVISION_MARK_LENGTH) !== ADDITION_OPEN
      || state.sliceDoc(r.to - REVISION_MARK_LENGTH, r.to) !== ADDITION_CLOSE) return null
    removals.push({ from: r.from, to: r.from + REVISION_MARK_LENGTH, insert: "" },
      { from: r.to - REVISION_MARK_LENGTH, to: r.to, insert: "" })
  }
  const changes = state.changes(removals.sort((a, b) => a.from - b.from))
  return { changes, selection: state.selection.map(changes), annotations: [Transaction.userEvent.of("input.review"), isolateHistory.of("full")] }
}

export function revisionDestination(
  additions: readonly Addition[], head: number, direction: 1 | -1, extraSteps = 0,
): number | null {
  const count = additions.length
  if (!count) return null
  // Opening order also gives each nested revision its own stop.
  let current = -1
  let after = 0
  while (after < count && additions[after].from < head) {
    if (head < additions[after].to) current = after
    after++
  }
  const first = current >= 0 ? current + direction : direction === 1 ? after : after - 1
  const index = ((first + extraSteps) % count + count) % count
  return additions[index].from + REVISION_MARK_LENGTH
}

// The outer selection parks at the table start while the cell owns the real caret.
function reviewSelection(view: EditorView): EditorSelection | null {
  const cell = viewInputControllers.get(view)
  if (!cell) return view.state.selection
  if (cell.composing) return null
  const from = activeCellStart(view.state, cell.row, cell.column)
  const { selectionStart, selectionEnd, selectionDirection } = cell.input
  if (from === null || selectionStart === null || selectionEnd === null) return null
  return selectionDirection === "backward"
    ? EditorSelection.single(from + selectionEnd, from + selectionStart)
    : EditorSelection.single(from + selectionStart, from + selectionEnd)
}

interface PendingReviewAction {
  readonly doc: EditorState["doc"]
  readonly selection: EditorSelection
  readonly direction: 1 | -1 | null
  readonly extraSteps: number
}

const pendingActions = new WeakMap<EditorView, PendingReviewAction>()

export function flushPendingReviewAction(view: EditorView): void {
  const pending = pendingActions.get(view)
  pendingActions.delete(view)
  if (!pending || view.state.doc !== pending.doc || !reviewSelection(view)?.eq(pending.selection)) return
  if (pending.direction === null) acceptSelectedAdditions(view)
  else moveToRevision(view, pending.selection, pending.direction, pending.extraSteps)
}

export function cancelPendingReviewAction(view: EditorView): void { pendingActions.delete(view) }

export function acceptSelectedAdditions(view: EditorView): boolean {
  const context = mathContexts.get(view)
  const selection = reviewSelection(view)
  if (!context || !selection) return false
  if (context.pending) {
    pendingActions.set(view, { doc: view.state.doc, selection, direction: null, extraSteps: 0 })
    return true
  }
  const spec = acceptAdditionSpec(view.state, context.snapshot.additions ?? [], selection)
  if (!spec) return false
  view.dispatch(spec)
  view.focus()
  return true
}

export function navigateAddition(view: EditorView, direction: 1 | -1): boolean {
  const context = mathContexts.get(view)
  const selection = reviewSelection(view)
  if (!context || !selection) return false
  if (!context.pending) return moveToRevision(view, selection, direction, 0)

  // The first click chooses a neighbor from an arbitrary caret. Subsequent clicks
  // move relative to that revision, even when the user reverses direction.
  const pending = pendingActions.get(view)
  const doc = view.state.doc
  if (pending?.direction && pending.doc === doc && selection.eq(pending.selection)) {
    pendingActions.set(view, { ...pending, extraSteps: pending.extraSteps + direction })
  } else {
    pendingActions.set(view, { doc, selection, direction, extraSteps: 0 })
  }
  return true
}

function moveToRevision(view: EditorView, selection: EditorSelection, direction: 1 | -1, extraSteps: number): boolean {
  const additions = mathContexts.get(view)?.snapshot.additions ?? []
  const destination = revisionDestination(additions, selection.main.head, direction, extraSteps)
  if (destination === null) return false
  view.focus()
  view.dispatch({ selection: EditorSelection.cursor(destination), scrollIntoView: true })
  return true
}
