import { ALIGNMENTS, sanitizeParagraphSpacing, type ParagraphAlignment, type ParagraphLineSpacing } from './paragraphLayout'
import type { UserSettings } from './settings'

export const HEADING_LEVELS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const
export type HeadingLevel = typeof HEADING_LEVELS[number]
export const HEADING_SIZE_MIN_PT = 6
export const HEADING_SIZE_MAX_PT = 96
const LEGACY_HEADING_SCALE = { h1: 1.8, h2: 1.5, h3: 1.25, h4: 1.125, h5: 1, h6: 0.875 }

export interface HeadingPreferences {
  // Null preserves the existing font stack, proportional size and literal line box.
  chineseFontFamily: string | null
  westernFontFamily: string | null
  fontSizePt: number | null
  paragraphAlignment: ParagraphAlignment
  paragraphLineSpacing: ParagraphLineSpacing | null
  paragraphIndent: 0 | 2 | 4
}
export type HeadingTypography = Record<HeadingLevel, HeadingPreferences>
export type ResolvedHeadingTypography = Omit<HeadingPreferences, 'chineseFontFamily' | 'westernFontFamily' | 'fontSizePt' | 'paragraphLineSpacing'> & {
  chineseFontFamily: string; westernFontFamily: string; fontSizePt: number; paragraphLineSpacing: ParagraphLineSpacing
}

export function sanitizeHeadingTypography(raw: unknown): HeadingTypography {
  const record = objectRecord(raw)
  const heading = (level: HeadingLevel): HeadingPreferences => sanitizeTextTypographyPreferences(record[level])
  return { h1: heading('h1'), h2: heading('h2'), h3: heading('h3'), h4: heading('h4'), h5: heading('h5'), h6: heading('h6') }
}

export function resolveHeadingTypography(settings: UserSettings, level: HeadingLevel): ResolvedHeadingTypography {
  const preference = settings.headingTypography[level]
  const fontSizePt = preference.fontSizePt ?? settings.fontSizePt * LEGACY_HEADING_SCALE[level]
  return {
    ...preference, fontSizePt,
    chineseFontFamily: preference.chineseFontFamily ?? settings.fontFamily,
    westernFontFamily: preference.westernFontFamily ?? settings.fontFamily,
    // Before heading controls existed, the unitless editor line height multiplied
    // the heading's em size. Retain that geometry until a line rule is chosen.
    paragraphLineSpacing: preference.paragraphLineSpacing ?? { kind: 'exact', pt: fontSizePt * settings.lineHeight },
  }
}

export function sanitizeTextTypographyPreferences(raw: unknown): HeadingPreferences {
  const value = objectRecord(raw)
  const font = (rawFont: unknown) => typeof rawFont === 'string' && rawFont.trim() ? rawFont.trim() : null
  return {
    chineseFontFamily: font(value.chineseFontFamily), westernFontFamily: font(value.westernFontFamily),
    fontSizePt: typeof value.fontSizePt === 'number' && Number.isFinite(value.fontSizePt)
      ? Math.max(HEADING_SIZE_MIN_PT, Math.min(HEADING_SIZE_MAX_PT, value.fontSizePt)) : null,
    paragraphAlignment: ALIGNMENTS.find(alignment => alignment === value.paragraphAlignment) ?? 'left',
    paragraphIndent: value.paragraphIndent === 2 || value.paragraphIndent === 4 ? value.paragraphIndent : 0,
    paragraphLineSpacing: value.paragraphLineSpacing == null ? null : sanitizeParagraphSpacing(value.paragraphLineSpacing, 1.6),
  }
}

function objectRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
}
