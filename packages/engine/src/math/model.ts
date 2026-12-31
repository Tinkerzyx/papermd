import { extractFigureIndex, type FigureIndex, readFigureReference, figureReferenceText } from "../figures/model"
import { extractAdditions, type Addition } from "../review/model"
import { extractTableIndex, type TableIndex, readTableReference, tableReferenceText } from "../tables/indexModel"
import { readEquationReference } from "../parse/equationRef"
import { mathTexOf } from "../semantic/math"
import type { Text } from "@codemirror/state"
import type { Tree } from "@lezer/common"

export interface Equation {
  readonly from: number
  readonly to: number
  readonly tex: string
  readonly number: string | null
  readonly labels: readonly string[]
}
export interface EquationSnapshot {
  readonly figures?: FigureIndex
  readonly additions?: readonly Addition[]
  readonly tables?: TableIndex
  readonly equations: readonly Equation[]
  readonly targets: Readonly<Record<string, Equation>>
  readonly duplicates: readonly string[]
}
export const EMPTY_EQUATIONS: EquationSnapshot = { equations: [], targets: Object.create(null), duplicates: [] }

/** TeX commands are read only outside comments and escaped backslashes. */
export function mathCommands(tex: string): { name: string; value: string; from: number; to: number }[] {
  const out: { name: string; value: string; from: number; to: number }[] = []
  for (let i = 0; i < tex.length; i++) {
    if (tex[i] === "%") {
      const end = tex.indexOf("\n", i)
      i = end < 0 ? tex.length : end
      continue
    }
    if (tex[i] !== "\\") continue
    if (!/[a-zA-Z]/.test(tex[i + 1] ?? "")) { i++; continue }
    const match = /^\\(label|eqref|ref|tag\*?|notag|nonumber)(?![A-Za-z])\s*/.exec(tex.slice(i))
    if (!match) continue
    const name = match[1]
    let end = i + match[0].length
    let value = ""
    if (name !== "notag" && name !== "nonumber") {
      if (tex[end] !== "{") continue
      const start = ++end
      let depth = 1
      while (end < tex.length && depth) {
        if (tex[end] === "\\") { end += 2; continue }
        if (tex[end] === "{") depth++
        if (tex[end] === "}") depth--
        if (depth) end++
      }
      if (depth) continue
      value = tex.slice(start, end).trim()
      end++
    }
    out.push({ name, value, from: i, to: end })
    i = end - 1
  }
  return out
}

function hasIndependentRowLabels(tex: string): boolean {
  return /\\begin\{(?:align|alignat|gather)\*?\}/.test(tex)
    && mathCommands(tex).filter(c => c.name === "label").length > 1
}

export function extractEquations(tree: Tree, doc: Text): EquationSnapshot {
  const equations: Equation[] = []
  const targets: Record<string, Equation> = Object.create(null)
  const duplicates = new Set<string>()
  let ordinal = 0
  tree.iterate({ enter(node) {
    if (["FencedCode", "CodeBlock", "InlineCode", "FrontMatter", "HTMLBlock"].includes(node.name)) return false
    if (node.name !== "MathBlock") return
    const marks = node.node.getChildren("MathMark")
    if (marks.length < 2) return false
    const tex = mathTexOf(doc.sliceString(node.from, node.to))
    const commands = mathCommands(tex)
    const tag = commands.find(c => c.name === "tag" || c.name === "tag*")
    const unnumbered = commands.some(c => c.name === "notag" || c.name === "nonumber") || /\\begin\{(?:equation|align|gather)\*\}/.test(tex)
    const number = tag?.value ?? (unnumbered ? null : String(++ordinal))
    if (tag) ordinal++
    const labels = commands.filter(c => c.name === "label").map(c => c.value)
    const equation = { from: node.from, to: node.to, tex, number, labels }
    equations.push(equation)
    for (const label of labels) {
      if (Object.prototype.hasOwnProperty.call(targets, label)) duplicates.add(label)
      else targets[label] = hasIndependentRowLabels(tex) ? { ...equation, number: null } : equation
    }
    return false
  } })
  return { equations, targets, duplicates: [...duplicates], tables: extractTableIndex(tree, doc), additions: extractAdditions(tree, doc), figures: extractFigureIndex(tree, doc) }
}

export function prepareMath(tex: string, display: boolean, snapshot = EMPTY_EQUATIONS, equation?: Equation) {
  const diagnostics: string[] = []
  if (readFigureReference(tex)) return { tex: figureReferenceText(tex, snapshot.figures), diagnostics }
  if (readTableReference(tex)) return { tex: tableReferenceText(tex, snapshot.tables ?? { tables: [], targets: {}, duplicates: [] }), diagnostics }
  const bracket = tex.startsWith("[-@eq:") ? readEquationReference(tex) : null
  if (bracket && bracket.to === tex.length) {
    const number = snapshot.targets[bracket.label]?.number
    if (number == null) diagnostics.push(`Missing equation: ${bracket.label}`)
    return { tex: `(${number ?? "??"})`, diagnostics }
  }
  if (hasIndependentRowLabels(tex)) diagnostics.push("Independent AMS row labels are not supported yet; use separate equation blocks")
  const commands = mathCommands(tex)
  let result = tex
  for (const c of [...commands].reverse()) {
    let replacement: string | null = null
    if (c.name === "label") {
      replacement = ""
      if (snapshot.duplicates.includes(c.value)) diagnostics.push(`Duplicate equation label: ${c.value}`)
    }
    if (c.name === "ref" || c.name === "eqref") {
      const target = snapshot.targets[c.value]
      const number = target?.number
      if (number == null) diagnostics.push(`Missing equation: ${c.value}`)
      const safeNumber = number ?? "??"
      replacement = c.name === "eqref" ? `(${safeNumber})` : safeNumber
    }
    if (replacement !== null) result = result.slice(0, c.from) + replacement + result.slice(c.to)
  }
  const hasTag = commands.some(c => c.name === "tag" || c.name === "tag*")
  if (display && equation?.number && !hasTag) result += `\n\\tag{${equation.number}}`
  return { tex: result, diagnostics }
}
