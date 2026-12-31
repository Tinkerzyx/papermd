import { DEFAULT_ELEMENT_SPACING, MAX_ELEMENT_SPACING_PT, resolveElementSpace } from './elementSpacing'
import { sanitizeTextTypographyPreferences, type HeadingPreferences, type ResolvedHeadingTypography } from './headingTypography'
import { ALIGNMENTS, type ParagraphAlignment } from './paragraphLayout'
import type { UserSettings } from './settings'

export const OBJECT_TEXT_KINDS = ['tableText', 'tableCaption', 'figureCaption'] as const
export type ObjectTextKind = typeof OBJECT_TEXT_KINDS[number]
export type ObjectTextPreferences = Omit<HeadingPreferences, 'paragraphAlignment'> & { paragraphAlignment: ParagraphAlignment | null }
export interface ObjectTypography {
  tableText: ObjectTextPreferences & { beforePt: number; afterPt: number }
  tableCaption: ObjectTextPreferences
  figureCaption: ObjectTextPreferences
}
export type ResolvedObjectTypography = ResolvedHeadingTypography & { beforePt: number; afterPt: number; documentAlignment: boolean }
const LEGACY_TABLE_FONT_SCALE = 0.93
const LEGACY_TABLE_LINE_MULTIPLE = 1.6

export function sanitizeObjectTypography(raw: unknown): ObjectTypography {
  const record = objectRecord(raw)
  const preference = (kind: ObjectTextKind): ObjectTextPreferences => {
    const value = objectRecord(record[kind])
    // Reuse the same bounded font/size/line/indent contract as heading text.
    const validated = sanitizeTextTypographyPreferences(value)
    return { ...validated, paragraphAlignment: ALIGNMENTS.find(alignment => alignment === value.paragraphAlignment) ?? null }
  }
  const table = objectRecord(record.tableText)
  return { tableText: { ...preference('tableText'), beforePt: boundedSpace(table.beforePt), afterPt: boundedSpace(table.afterPt) },
    tableCaption: preference('tableCaption'), figureCaption: preference('figureCaption') }
}

export function resolveObjectTypography(settings: UserSettings, kind: ObjectTextKind): ResolvedObjectTypography {
  const value = settings.objectTypography[kind]
  const fontSizePt = value.fontSizePt ?? Number((settings.fontSizePt * (kind === 'tableText' ? LEGACY_TABLE_FONT_SCALE : 1)).toFixed(6))
  const space = kind === 'tableText' ? settings.objectTypography.tableText
    : resolveElementSpace(settings.elementSpacingPt, kind, settings.fontSizePt)
  return { ...value, fontSizePt, chineseFontFamily: value.chineseFontFamily ?? settings.chineseFontFamily,
    westernFontFamily: value.westernFontFamily ?? settings.westernFontFamily,
    paragraphAlignment: value.paragraphAlignment ?? (kind === 'tableText' ? 'left' : 'center'),
    paragraphLineSpacing: value.paragraphLineSpacing ?? { kind: 'atLeast', pt: Number((fontSizePt * (kind === 'tableText' ? LEGACY_TABLE_LINE_MULTIPLE : settings.lineHeight)).toFixed(6)) },
    documentAlignment: kind === 'tableText' && value.paragraphAlignment === null,
    beforePt: 'beforePt' in space ? space.beforePt : space.before,
    afterPt: 'afterPt' in space ? space.afterPt : space.after }
}

export function resetTypographySpacing(settings: UserSettings): Pick<UserSettings, 'elementSpacingPt' | 'objectTypography'> {
  return { elementSpacingPt: DEFAULT_ELEMENT_SPACING, objectTypography: { ...settings.objectTypography,
    tableText: { ...settings.objectTypography.tableText, beforePt: 0, afterPt: 0 } } }
}

function boundedSpace(raw: unknown): number {
  return typeof raw === 'number' && Number.isFinite(raw) ? Math.max(0, Math.min(MAX_ELEMENT_SPACING_PT, raw)) : 0
}
function objectRecord(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {}
}
