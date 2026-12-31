/** Persisted null sides retain legacy, font-aware defaults until explicitly edited. */
export interface ElementSpace { before: number | null; after: number | null }
export const ELEMENT_SPACING_KINDS = [
  "body", "h1", "h2", "h3", "h4", "h5", "h6", "formula", "table", "image", "tableCaption", "figureCaption",
] as const
export type ElementSpacingKind = typeof ELEMENT_SPACING_KINDS[number]
export type ElementSpacing = Record<ElementSpacingKind, ElementSpace>
export const MAX_ELEMENT_SPACING_PT = 180
export const ELEMENT_SPACING_STEP_PT = 0.25
const LEGACY_TABLE_SPACING_EM = 0.8
const LEGACY_FORMULA_SPACING_PT = 3
const LEGACY_FIGURE_CAPTION_BEFORE_PT = 6

export const DEFAULT_ELEMENT_SPACING: ElementSpacing = {
  body: { before: null, after: null },
  h1: { before: null, after: null }, h2: { before: null, after: null },
  h3: { before: null, after: null }, h4: { before: null, after: null },
  h5: { before: null, after: null }, h6: { before: null, after: null },
  formula: { before: null, after: null }, table: { before: null, after: null },
  image: { before: null, after: null }, tableCaption: { before: null, after: null },
  figureCaption: { before: null, after: null },
}

export function sanitizeElementSpacing(raw: unknown, legacyPixels = false): ElementSpacing {
  const record = objectRecord(raw)
  const pair = (kind: ElementSpacingKind): ElementSpace => {
    const value = objectRecord(record[kind])
    return { before: spacingNumber(value.before, legacyPixels), after: spacingNumber(value.after, legacyPixels) }
  }
  return {
    body: pair("body"), h1: pair("h1"), h2: pair("h2"), h3: pair("h3"),
    h4: pair("h4"), h5: pair("h5"), h6: pair("h6"), formula: pair("formula"),
    table: pair("table"), image: pair("image"), tableCaption: pair("tableCaption"), figureCaption: pair("figureCaption"),
  }
}

export function resolveElementSpace(spacing: ElementSpacing, kind: ElementSpacingKind, fontSizePt: number) {
  const fallback = kind === "table" ? roundPoints(fontSizePt * LEGACY_TABLE_SPACING_EM)
    : kind === "formula" ? LEGACY_FORMULA_SPACING_PT : 0
  return {
    before: spacing[kind].before ?? (kind === "figureCaption" ? LEGACY_FIGURE_CAPTION_BEFORE_PT : fallback),
    after: spacing[kind].after ?? fallback,
  }
}

export function applyElementSpacing(spacing: ElementSpacing, fontSizePt: number): void {
  for (const kind of ELEMENT_SPACING_KINDS) {
    const pair = resolveElementSpace(spacing, kind, fontSizePt)
    const cssKind = kind.replace(/[A-Z]/g, match => `-${match.toLowerCase()}`)
    for (const side of ["before", "after"] as const) {
      document.documentElement.style.setProperty(`--omd-space-${cssKind}-${side}`, `${pair[side]}pt`)
    }
  }
  // Standalone inline math previously had no display-block padding.
  for (const side of ["before", "after"] as const) {
    document.documentElement.style.setProperty(`--omd-space-inline-formula-${side}`, `${spacing.formula[side] ?? 0}pt`)
  }
}

function spacingNumber(value: unknown, legacyPixels: boolean): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null
  return roundPoints(Math.max(0, Math.min(MAX_ELEMENT_SPACING_PT, value * (legacyPixels ? 0.75 : 1))))
}

function roundPoints(value: number): number {
  const factor = 1000
  return Math.round(value * factor) / factor
}

function objectRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {}
}
