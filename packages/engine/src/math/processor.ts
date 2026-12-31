import { ChangeSet, type Text } from "@codemirror/state"
import { TreeFragment, type PartialParse } from "@lezer/common"
import { markdownStructureParser } from "../parse/markdownStructure"
import { TextInput } from "../documentIndex/textInput"
import { extractEquations, type EquationSnapshot } from "./model"

/** Runs in a worker. Unchanged Markdown fragments are reused across edits. */
export function createEquationProcessor() {
  let doc: Text
  let fragments: readonly TreeFragment[] = []
  let parse: PartialParse | null = null
  function step(): EquationSnapshot | null {
    parse ??= markdownStructureParser().startParse(new TextInput(doc), fragments)
    const tree = parse.advance()
    if (!tree) return null
    fragments = TreeFragment.addTree(tree)
    parse = null
    return extractEquations(tree, doc)
  }
  return {
    open(value: Text) { doc = value; fragments = []; parse = null },
    change(json: unknown) {
      const change = ChangeSet.fromJSON(json)
      const ranges: { fromA: number; toA: number; fromB: number; toB: number }[] = []
      change.iterChangedRanges((fromA, toA, fromB, toB) => ranges.push({ fromA, toA, fromB, toB }))
      doc = change.apply(doc)
      fragments = TreeFragment.applyChanges(fragments, ranges)
      parse = null
    },
    step,
    finish() { let result; do { result = step() } while (!result); return result },
  }
}
