export type ParagraphAlignment = 'left' | 'center' | 'right' | 'justify' | 'distribute'
export type ParagraphLineSpacing =
  | { kind: 'single' | 'oneAndHalf' | 'double' }
  | { kind: 'multiple'; value: number }
  | { kind: 'atLeast' | 'exact'; pt: number }
export const ALIGNMENTS: readonly ParagraphAlignment[] = ['left', 'center', 'right', 'justify', 'distribute']
export const LINE_SPACING_KINDS: readonly ParagraphLineSpacing['kind'][] = ['single', 'oneAndHalf', 'double', 'atLeast', 'exact', 'multiple']
export const MAX_LINE_SPACING_PT = 240
export const MAX_LINE_MULTIPLE = 10

export function sanitizeParagraphSpacing(raw: unknown, legacy: number): ParagraphLineSpacing {
  if (!raw || typeof raw !== 'object') return { kind: 'multiple', value: legacy }
  const value = raw as Record<string, unknown>
  if (value.kind === 'single' || value.kind === 'oneAndHalf' || value.kind === 'double') return { kind: value.kind }
  if (value.kind === 'atLeast' || value.kind === 'exact') return { kind: value.kind, pt: finite(value.pt, 18, 1, MAX_LINE_SPACING_PT) }
  if (value.kind === 'multiple') return { kind: 'multiple', value: finite(value.value, legacy, 0.5, MAX_LINE_MULTIPLE) }
  return { kind: 'multiple', value: legacy }
}

export function paragraphLineCss(spacing: ParagraphLineSpacing, natural = 'var(--omd-body-natural-line-height, 1em)'): string {
  if ('pt' in spacing) return spacing.kind === 'atLeast' ? `max(${natural}, ${spacing.pt}pt)` : `${spacing.pt}pt`
  const factor = spacing.kind === 'multiple' ? spacing.value : spacing.kind === 'oneAndHalf' ? 1.5 : spacing.kind === 'double' ? 2 : 1
  return `calc(${natural} * ${factor})`
}

function finite(value: unknown, fallback: number, min: number, max: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback
}
