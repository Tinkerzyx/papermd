import { WidgetType, type EditorView } from "@codemirror/view"
import { bindEquationReference } from "./dom"
export class EquationReferenceWidget extends WidgetType {
  constructor(readonly source: string) { super() }
  eq(other: EquationReferenceWidget) { return other.source === this.source }
  toDOM(view: EditorView) {
    const el = document.createElement("a")
    bindEquationReference(el, this.source, view)
    return el
  }
  ignoreEvent() { return true }
}
