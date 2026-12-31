import { readFigureReference, figureReferenceText } from "../figures/model"
import { readTableReference, tableReferenceText, EMPTY_TABLE_INDEX } from "../tables/indexModel"
import { readEquationReference } from "../parse/equationRef"
import type { EditorView } from "@codemirror/view"
import { EMPTY_EQUATIONS, prepareMath, type EquationSnapshot } from "./model"
import { renderMathMarkup } from "./renderer"

export interface MathContext { snapshot: EquationSnapshot; revision: number; pending: boolean }
export const mathContexts = new WeakMap<EditorView, MathContext>()
export const mathViews = new WeakMap<HTMLElement, EditorView>()
interface Binding { tex: string; display: boolean; view?: EditorView; active: () => boolean; generation: number; renderedKey?: string }
const bindings = new WeakMap<HTMLElement, Binding>()

function viewOf(el: HTMLElement, binding: Binding): EditorView | undefined {
  return binding.view ?? mathViews.get(el.closest<HTMLElement>(".cm-editor")!)
}

export async function bindMathElement(
  el: HTMLElement, tex: string, display: boolean,
  active: () => boolean = () => true, view?: EditorView,
): Promise<void> {
  const binding = { tex, display, active, view, generation: (bindings.get(el)?.generation ?? 0) + 1 }
  bindings.set(el, binding)
  el.dataset.omdMath = "true"
  el.dataset.latex = tex
  await refreshMathElement(el, binding)
}

async function refreshMathElement(el: HTMLElement, binding: Binding): Promise<void> {
  const generation = ++binding.generation
  // Allow newly-created table DOM to attach before looking up its editor context.
  await Promise.resolve()
  const view = viewOf(el, binding)
  const context = view && mathContexts.get(view)
  const revision = context?.revision
  const snapshot = context?.snapshot ?? EMPTY_EQUATIONS
  let pos: number | undefined
  if (binding.display && view) {
    try { pos = view.posAtDOM(el) } catch { pos = undefined }
  }
  const equation = binding.display && !context?.pending
    ? snapshot.equations.find(eq => pos !== undefined && pos >= eq.from && pos <= eq.to)
    : undefined
  if (binding.display) {
    if (equation?.number) el.dataset.equationNumber = equation.number
    else delete el.dataset.equationNumber
  }
  const prepared = prepareMath(binding.tex, binding.display, snapshot, equation)
  const renderKey = `${binding.display}:${prepared.tex}`
  if (binding.renderedKey === renderKey) {
    el.classList.toggle("omd-equation-warning", prepared.diagnostics.length > 0)
    el.title = prepared.diagnostics.join("\n")
    return
  }
  const current = () => bindings.get(el) === binding && binding.generation === generation
    && binding.active() && (!context || context.revision === revision)
  try {
    const html = await renderMathMarkup(prepared.tex, binding.display)
    if (!current()) return
    binding.renderedKey = renderKey
    const changed = el.innerHTML !== html
    if (changed) el.innerHTML = html
    el.dataset.omdRender = "mathjax"
    el.classList.toggle("omd-equation-warning", prepared.diagnostics.length > 0)
    el.title = prepared.diagnostics.join("\n")
    el.removeAttribute("data-math-error")
    el.classList.remove("omd-block-error")
    if (changed) view?.requestMeasure()
  } catch (error) {
    if (!current()) return
    binding.renderedKey = undefined
    el.textContent = binding.display ? `$$\n${binding.tex}\n$$` : `$${binding.tex}$`
    el.dataset.omdRender = "error"
    el.dataset.mathError = error && typeof error === "object" && "message" in error ? String(error.message) : String(error)
    el.title = el.dataset.mathError
    view?.requestMeasure()
  }
}

export function refreshMathView(view: EditorView): void {
  for (const el of view.dom.querySelectorAll<HTMLElement>("[data-omd-math]")) {
    const binding = bindings.get(el)
    if (binding) void refreshMathElement(el, binding)
  }
  for (const el of view.dom.querySelectorAll<HTMLElement>("[data-equation-ref]")) updateReference(el, view)
}

export function updateReference(el: HTMLElement, view: EditorView): void {
  const context = mathContexts.get(view)
  const label = el.dataset.equationRef ?? ""
  const figure = el.dataset.figureRef === "true"
  const figureIndex = context?.snapshot.figures
  const table = el.dataset.tableRef === "true"
  const tableIndex = context?.snapshot.tables ?? EMPTY_TABLE_INDEX
  const target = figure ? figureIndex?.targets[label] : table ? tableIndex.targets[label] : context?.snapshot.targets[label]
  const duplicate = figure ? figureIndex?.duplicates.includes(label) : table ? tableIndex.duplicates.includes(label) : context?.snapshot.duplicates.includes(label)
  const number = target?.number ?? "??"
  el.textContent = figure ? figureReferenceText(el.dataset.referenceSource ?? "", figureIndex) : table ? tableReferenceText(el.dataset.referenceSource ?? "", tableIndex)
    : el.dataset.equationRefKind === "eqref" ? `(${number})` : String(number)
  const missing = target?.number == null || ((table || figure) && !!duplicate)
  el.classList.toggle("omd-equation-warning", missing || !!duplicate)
  const domain = figure ? "figure" : table ? "table" : "equation"
  el.title = duplicate ? `Duplicate ${domain} label: ${label}` : !missing ? label : `Missing ${domain}: ${label}`
  el.onclick = event => {
    event.preventDefault()
    const latest = mathContexts.get(view)
    const destination = figure ? latest?.snapshot.figures?.targets[label] : table ? latest?.snapshot.tables?.targets[label] : latest?.snapshot.targets[label]
    if (!destination || latest?.pending || duplicate) return
    view.dispatch({ selection: { anchor: Math.min(view.state.doc.length, destination.from) }, scrollIntoView: true })
    view.focus()
  }
}

export function bindEquationReference(el: HTMLElement, source: string, view?: EditorView): void {
  const tableReference = readTableReference(source)
  const figureReference = readFigureReference(source)
  if (figureReference) el.dataset.figureRef = "true"
  else delete el.dataset.figureRef
  const reference = figureReference ?? tableReference ?? readEquationReference(source)
  if (tableReference) el.dataset.tableRef = "true"
  else delete el.dataset.tableRef
  el.dataset.referenceSource = source
  el.className = "omd-equation-ref"
  el.setAttribute("href", "#")
  el.dataset.equationRefKind = reference && "kind" in reference ? reference.kind : "ref"
  el.dataset.equationRef = reference?.label ?? ""
  el.textContent = source
  queueMicrotask(() => {
    const host = view ?? mathViews.get(el.closest<HTMLElement>(".cm-editor")!)
    if (host) updateReference(el, host)
  })
}
