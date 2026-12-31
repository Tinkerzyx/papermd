import { isolateHistory } from "@codemirror/commands"
import { Prec, type EditorState, type TransactionSpec } from "@codemirror/state"
import { keymap, type Command } from "@codemirror/view"
import { isLivePreview } from "../modes/livePreview"
import { inVerbatim } from "../parse/verbatim"
import { compactInputLine, compactModeEnabled, enterCompactInput } from "./config"
import { isStructuralBlank, proseParagraphAt, topLevelHeadingAt } from "./semantics"

export function compactParagraphSpec(state: EditorState): TransactionSpec | null {
  if (!enabled(state) || state.selection.ranges.length !== 1) return null
  const selection = state.selection.main
  const line = state.doc.lineAt(selection.head)
  if (selection.empty && isStructuralBlank(state, line)) return { selection: state.selection }
  if (inVerbatim(state, selection.head)) return null
  const paragraph = proseParagraphAt(state, selection.head)
  if (!paragraph && !topLevelHeadingAt(state, selection.head)) return null
  if (!selection.empty && (!paragraph || selection.from < paragraph.from || selection.to > paragraph.to)) return null
  return paragraphBreak(selection.from, selection.to, selection.empty && selection.head === paragraph?.from)
}

/** Exit a rendered table with a real prose paragraph on both sides of the caret. */
export function compactBlockExitSpec(state: EditorState, end: number): TransactionSpec | null {
  if (!enabled(state)) return null
  return paragraphBreak(end, end)
}

function enabled(state: EditorState): boolean {
  return !state.readOnly && compactModeEnabled(state) && state.field(isLivePreview, false) === true
}

function paragraphBreak(from: number, to: number, before = false): TransactionSpec {
  const insert = "\n\n"
  const anchor = before ? from : from + insert.length
  return { changes: { from, to, insert }, selection: { anchor }, effects: enterCompactInput.of(anchor),
    userEvent: "input", annotations: isolateHistory.of("full"), scrollIntoView: true }
}

export function compactMergeSpec(state: EditorState, forward: boolean): TransactionSpec | null {
  if (!enabled(state) || state.selection.ranges.length !== 1 || !state.selection.main.empty) return null
  const head = state.selection.main.head
  const line = state.doc.lineAt(head)
  const paragraph = proseParagraphAt(state, head)
  const input = state.field(compactInputLine, false) === line.from && isStructuralBlank(state, line)
  if (!paragraph && !(input && !forward)) return null
  const edge = paragraph ? (forward ? paragraph.to : paragraph.from) : line.from
  if (head !== edge) return null
  const step = forward ? 1 : -1
  for (let number = line.number + step; number > 0 && number <= state.doc.lines; number += step) {
    const neighbor = state.doc.line(number)
    if (isStructuralBlank(state, neighbor)) continue
    const at = forward ? neighbor.from : neighbor.to
    const other = proseParagraphAt(state, at)
    if (!other || (forward ? other.from !== at : other.to !== at)) return null
    if (Math.abs(number - line.number) === 1 && !input) return null
    const from = forward ? head : at
    const to = forward ? at : head
    return {
      changes: { from, to, insert: "" }, selection: { anchor: from },
      annotations: isolateHistory.of("full"), userEvent: forward ? "delete.forward" : "delete.backward",
      scrollIntoView: true,
    }
  }
  return null
}

function command(plan: (state: EditorState) => TransactionSpec | null): Command {
  return view => {
    const spec = plan(view.state)
    if (!spec) return false
    if (spec.changes) view.dispatch(spec)
    return true
  }
}

/** Registered after the table/code/fence/quote/list Enter owners. */
export const compactEditingKeymap = Prec.highest(keymap.of([
  { key: "Enter", run: command(compactParagraphSpec) },
  { key: "Backspace", run: command(state => compactMergeSpec(state, false)) },
  { key: "Delete", run: command(state => compactMergeSpec(state, true)) },
]))
