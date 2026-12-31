import { syntaxTree } from "@codemirror/language"
import type { SyntaxNode } from "@lezer/common"
import { Decoration, ViewPlugin, type DecorationSet, type EditorView, type ViewUpdate } from "@codemirror/view"
import { isLivePreview } from "../modes/livePreview"
import { figureCandidate } from "../figures/model"
import { compactInputLine } from "../compact/config"
import { isStructuralBlank } from "../compact/semantics"
import { isMathOnlyBodyLine } from "../semantic/bodyLine"

const FIRST_BODY_LINE = Decoration.line({ class: "omd-body-text omd-body-first" })
const IMAGE_LINE = Decoration.line({ class: "omd-body-text omd-image-line" })
const FORMULA_LINE = Decoration.line({ class: "omd-body-text omd-standalone-math" })

/** Viewport-only line styling: no source edits, full-document work or block decorations. */
function bodyDecorations(view: EditorView): DecorationSet {
  if (!view.state.field(isLivePreview, false)) return Decoration.none
  const tree = syntaxTree(view.state)
  const lines = new Set<number>()
  const inputLine = view.state.field(compactInputLine, false)
  const imageParagraphs = new Map<number, boolean>()
  const ranges = []
  for (const visible of view.visibleRanges) {
    const first = view.state.doc.lineAt(visible.from).number
    const last = view.state.doc.lineAt(visible.to).number
    for (let number = first; number <= last; number++) {
      if (lines.has(number)) continue
      lines.add(number)
      const line = view.state.doc.line(number)
      if (!line.text.trim() && line.from === inputLine && (!view.state.doc.length || isStructuralBlank(view.state, line))) {
        ranges.push(FIRST_BODY_LINE.range(line.from))
        continue
      }
      if (line.from >= tree.length || !line.text.trim()) continue
      let node: SyntaxNode | null = tree.resolveInner(line.from, 1)
      while (node && node.name !== "Paragraph") node = node.parent
      if (!node || node.parent?.name !== "Document") continue
      let image = imageParagraphs.get(node.from)
      if (image === undefined) { image = !!figureCandidate(node, view.state.doc); imageParagraphs.set(node.from, image) }
      const decoration = image ? IMAGE_LINE : isMathOnlyBodyLine(node, view.state, line.from, line.to) ? FORMULA_LINE : FIRST_BODY_LINE
      ranges.push(decoration.range(line.from))
    }
  }
  return Decoration.set(ranges, true)
}

export const bodyTypographyExtension = ViewPlugin.fromClass(class {
  decorations: DecorationSet
  constructor(view: EditorView) { this.decorations = bodyDecorations(view) }
  update(update: ViewUpdate) {
    if (update.docChanged || update.viewportChanged || syntaxTree(update.startState) !== syntaxTree(update.state)
      || update.startState.field(compactInputLine, false) !== update.state.field(compactInputLine, false)
      || update.transactions.some(transaction => transaction.reconfigured)) this.decorations = bodyDecorations(update.view)
  }
}, { decorations: plugin => plugin.decorations })
