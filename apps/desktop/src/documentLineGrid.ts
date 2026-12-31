import { isWindows } from './platform'
import type { ParagraphLineSpacing } from './paragraphLayout'

export const GRID_TARGETS = ['body', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const
export type GridTarget = typeof GRID_TARGETS[number]
export interface DocumentLineGrid {
  enabled: boolean
  pitchPt: number
  body: boolean
  headings: Record<Exclude<GridTarget, 'body'>, boolean>
}
export const DEFAULT_GRID_PITCH_PT = 15.6
export const MIN_GRID_PITCH_PT = 1
export const MAX_GRID_PITCH_PT = 240
export function sanitizeDocumentLineGrid(raw: unknown): DocumentLineGrid {
  const value = record(raw), headings = record(value.headings)
  const snap = (name: string) => headings[name] !== false
  return { enabled: value.enabled === true,
    pitchPt: typeof value.pitchPt === 'number' && Number.isFinite(value.pitchPt)
      ? Math.round(Math.min(MAX_GRID_PITCH_PT, Math.max(MIN_GRID_PITCH_PT, value.pitchPt)) * 20) / 20 : DEFAULT_GRID_PITCH_PT,
    body: value.body !== false,
    headings: { h1: snap('h1'), h2: snap('h2'), h3: snap('h3'), h4: snap('h4'), h5: snap('h5'), h6: snap('h6') } }
}

/** Font metrics remain unchanged; the document grid is an independent geometry layer. */
export function gridLineHeightPt(naturalPt: number, spacing: ParagraphLineSpacing, pitchPt: number): number {
  if (spacing.kind === 'exact') return spacing.pt
  // Quantize at Word's twip boundary before ceil, avoiding 15.600000000002 -> two slots.
  const naturalTwips = Math.round(naturalPt * 20), pitchTwips = Math.round(pitchPt * 20)
  const base = Math.max(1, Math.ceil(naturalTwips / pitchTwips)) * pitchTwips / 20
  if (spacing.kind === 'atLeast') return Math.max(base, spacing.pt)
  const multiple = spacing.kind === 'multiple' ? spacing.value : spacing.kind === 'oneAndHalf' ? 1.5 : spacing.kind === 'double' ? 2 : 1
  // Word on Windows treats the snapped natural height as a floor. A 15 pt
  // heading already occupying two slots stays there at 1.5 and double spacing.
  if (isWindows()) return Math.max(base, pitchTwips / 20 * multiple)
  return base * Math.max(1, multiple)
}

export function snapsToGrid(target: GridTarget, grid: DocumentLineGrid, spacing: ParagraphLineSpacing): boolean {
  const align = target === 'body' ? grid.body : grid.headings[target]
  return grid.enabled && align && spacing.kind !== 'exact'
}

export function gridHeightPublisher(target: GridTarget, grid: DocumentLineGrid, spacing: ParagraphLineSpacing): ((naturalPt: number) => void) | undefined {
  if (!snapsToGrid(target, grid, spacing)) return undefined
  return naturalPt => document.documentElement.style.setProperty(`--omd-${target}-line-height`, `${gridLineHeightPt(naturalPt, spacing, grid.pitchPt)}pt`)
}
function record(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {}
}
