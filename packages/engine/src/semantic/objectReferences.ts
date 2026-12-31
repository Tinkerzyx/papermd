/** Worker-safe object-reference tokens shared by preview, indexing and Word output. */
export interface EquationReference {
  readonly kind: "ref" | "eqref"
  readonly label: string
  readonly to: number
}

// Sticky matching reads only the candidate at the requested source offset.
const TEX_REFERENCE = /\\(eqref|ref)\{([^{}\n]+)\}/y
const BRACKET_REFERENCE = /\[-@(eq:[^\s\[\]{}]+)\]/y

export function readEquationReference(source: string, from = 0): EquationReference | null {
  const pattern = source[from] === "[" ? BRACKET_REFERENCE : TEX_REFERENCE
  pattern.lastIndex = from
  const match = pattern.exec(source)
  if (!match) return null
  return pattern === BRACKET_REFERENCE
    ? { kind: "eqref", label: match[1], to: pattern.lastIndex }
    : { kind: match[1] === "ref" ? "ref" : "eqref", label: match[2], to: pattern.lastIndex }
}


const FIGURE_REFERENCE = /(?:\[(-?)@(fig[:-][^\s\[\]{};,]+)\]|@(fig-[\p{L}\p{N}_-]+))/uy
export function readFigureReference(source: string, from = 0) {
  FIGURE_REFERENCE.lastIndex = from
  const match = FIGURE_REFERENCE.exec(source)
  return match ? { label: match[2] ?? match[3], suppressed: match[1] === '-', to: FIGURE_REFERENCE.lastIndex } : null
}

export interface TableReference { readonly label: string; readonly suppressed: boolean; readonly to: number }
const TABLE_REFERENCE = /(?:\[(-?)@(tbl[:-][^\s\[\]{};,]+)\]|@(tbl-[\p{L}\p{N}_-]+))/uy
export function readTableReference(source: string, from = 0): TableReference | null {
  TABLE_REFERENCE.lastIndex = from
  const match = TABLE_REFERENCE.exec(source)
  return match ? { label: match[2] ?? match[3], suppressed: match[1] === "-", to: TABLE_REFERENCE.lastIndex } : null
}
