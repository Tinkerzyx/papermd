import type { EditorState } from "@codemirror/state"
import type { DecoSpec } from "../decorations/types"
import { REPLACE_BLOCK } from "../decorations/types"
import { compactInputLine, compactModeEnabled } from "./config"
import { isStructuralBlank } from "./semantics"

/** Shares the live builder's seed, dirty ranges and viewport window. Never CSS-hide CM lines. */
export function collectCompactGaps(state: EditorState, from: number, to: number, out: DecoSpec[]): void {
  if (!compactModeEnabled(state)) return
  const input = state.field(compactInputLine, false)
  for (let pos = state.doc.lineAt(from).from; pos <= Math.min(to, state.doc.length);) {
    const line = state.doc.lineAt(pos)
    if (line.from !== input && isStructuralBlank(state, line)) {
      out.push({ from: line.from, to: line.to, tag: "compact:gap", deco: REPLACE_BLOCK })
    }
    pos = line.to + 1
  }
}
