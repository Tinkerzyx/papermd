import { sanitizeDocumentLineGrid, type DocumentLineGrid } from "./documentLineGrid"
import { sanitizeObjectTypography, type ObjectTypography } from "./objectTypography"
import { sanitizeHeadingTypography, type HeadingTypography } from "./headingTypography"
import { ALIGNMENTS, sanitizeParagraphSpacing, type ParagraphAlignment, type ParagraphLineSpacing } from './paragraphLayout'
import {
  DEFAULT_AUTO_PAIR,
  DEFAULT_PRINT_SETUP,
  MARGIN_MAX_MM,
  MARGIN_MIN_MM,
  sanitizePrintSetup,
  type AutoPairOptions,
  type HeadingPageBreak,
  type PageOrientation,
  type PaperName,
} from "@omd/engine"
import type { StoredLocale } from "./i18n"
import { DEFAULT_ELEMENT_SPACING, sanitizeElementSpacing, type ElementSpacing } from "./elementSpacing"

export { pageSetupFromSettings } from "./exportPolicy"

export type AppTheme = "system" | "light" | "dark"
export type DefaultEditorMode = "live" | "source"
export type TabSize = 2 | 4

export const FONT_SIZE_MIN = 9
export const FONT_SIZE_MAX = 24

export const LINE_HEIGHT_MIN = 1.2
export const LINE_HEIGHT_MAX = 2.4

export type ExportScale = 1 | 2 | 3
export type ExportPaper = PaperName
export type ExportOrientation = PageOrientation
export type ExportHeadingPageBreak = HeadingPageBreak

export const EXPORT_PAPERS = ["a4", "letter"] as const
export const EXPORT_ORIENTATIONS = ["portrait", "landscape"] as const
export const EXPORT_HEADING_BREAKS = ["none", "h1", "h1-h2"] as const
export const EXPORT_MARGIN_MIN_MM = MARGIN_MIN_MM
export const EXPORT_MARGIN_MAX_MM = MARGIN_MAX_MM

export const EXPORT_WIDTH_DEFAULT = 800
export const EXPORT_WIDTH_MIN = 320
export const EXPORT_WIDTH_MAX = 1920

export const EXPORT_WIDTH_PRESETS = [
  { value: 640, labelKey: "settings.export.width.640" },
  { value: EXPORT_WIDTH_DEFAULT, labelKey: "settings.export.width.800" },
  { value: 1200, labelKey: "settings.export.width.1200" },
  { value: EXPORT_WIDTH_MAX, labelKey: "settings.export.width.1920" },
] as const

/** The pixel-density multipliers the PNG exporter accepts. */
export const EXPORT_SCALE_OPTIONS = [1, 2, 3] as const

export const LINE_HEIGHT_PRESETS = [
  { value: 1.4, labelKey: "settings.lineHeight.compact" },
  { value: 1.6, labelKey: "settings.lineHeight.default" },
  { value: 1.8, labelKey: "settings.lineHeight.spacious" },
  { value: 2.0, labelKey: "settings.lineHeight.double" },
] as const

export const FONT_FAMILY_PRESETS = [
  { labelKey: "settings.font.systemDefault", value: "system-ui, -apple-system, 'Segoe UI', sans-serif" },
  { labelKey: "settings.font.monospace", value: "ui-monospace, Menlo, Monaco, 'Cascadia Mono', Consolas, monospace" },
  { labelKey: "settings.font.serif", value: "Georgia, 'Times New Roman', serif" },
] as const

export interface UserSettings {
  documentLineGrid: DocumentLineGrid
  theme: AppTheme
  fontSizePt: number
  fontFamily: string
  chineseFontFamily: string
  westernFontFamily: string
  paragraphIndent: 0 | 2 | 4
  elementSpacingPt: ElementSpacing
  objectTypography: ObjectTypography
  headingTypography: HeadingTypography
  paragraphAlignment: ParagraphAlignment
  paragraphLineSpacing: ParagraphLineSpacing
  lineHeight: number
  tabSize: TabSize
  defaultMode: DefaultEditorMode
  /** Live-only structural gap folding; Source always shows the original Markdown. */
  compactMode: boolean
  spellcheck: boolean
  /** Engine-owned auto pairing toggles; persisted as one nested settings field. */
  autoPair: AutoPairOptions
  locale: StoredLocale
  /** CSS pixel width the PNG exporter renders at (see `EXPORT_WIDTH_MIN/MAX`). */
  exportWidth: number
  /** Pixel-density multiplier applied to `exportWidth` (1x/2x/3x). */
  exportScale: ExportScale
  exportHtmlLayout: "continuous" | "paged"
  /** Shared by PDF, Word and paged HTML. PNG and continuous HTML ignore this. */
  exportPaper: ExportPaper
  exportOrientation: ExportOrientation
  exportHeadingPageBreak: ExportHeadingPageBreak
  exportMarginTopMm: number
  exportMarginRightMm: number
  exportMarginBottomMm: number
  exportMarginLeftMm: number
  /** Document title in the header and page number in the footer. */
  exportHeaderFooter: boolean
  /**
   * Persisted opt-in for logging at all. Default `false`: a fresh install
   * writes no log file until the user turns logging on (Rust reads the key out
   * of this JSON blob; see `constants.ts` `LOGGING_SETTINGS_KEY`).
   */
  loggingEnabled: boolean
  /** Changes whenever logging consent changes, so old session markers cannot
   * be mistaken for the immediately preceding run after an unlogged interval. */
  loggingGeneration: number
  /**
   * Persisted flag that raises the log level to `debug` on the next launch
   * (Rust reads the key out of this JSON blob; see `constants.ts`
   * `VERBOSE_LOGGING_SETTINGS_KEY`). The `OMD_LOG` env var still wins.
   */
  verboseLogging: boolean
  /** Whether to check for updates automatically on startup (main window only). Default `true`. */
  autoCheckUpdates: boolean
}

export const DEFAULT_SETTINGS: UserSettings = {
  theme: "system",
  fontSizePt: 12,
  fontFamily: FONT_FAMILY_PRESETS[0].value,
  chineseFontFamily: FONT_FAMILY_PRESETS[0].value,
  westernFontFamily: FONT_FAMILY_PRESETS[0].value,
  paragraphIndent: 0,
  documentLineGrid: sanitizeDocumentLineGrid(undefined),
  elementSpacingPt: DEFAULT_ELEMENT_SPACING,
  objectTypography: sanitizeObjectTypography(undefined),
  headingTypography: sanitizeHeadingTypography(undefined),
  paragraphAlignment: 'left',
  paragraphLineSpacing: { kind: 'multiple', value: 1.6 },
  lineHeight: 1.6,
  tabSize: 2,
  defaultMode: "live",
  compactMode: true,
  spellcheck: false,
  // 引擎默认值的单一来源（packages/engine/src/format/autoPair.ts）；此处只做浅拷贝，
  // 避免 desktop 侧再维护一份必须与引擎一致的字面量。
  autoPair: { ...DEFAULT_AUTO_PAIR },
  locale: "auto",
  // A 4K/Retina-safe PNG: 800 CSS px at 2x yields 1600 px wide.
  exportWidth: EXPORT_WIDTH_DEFAULT,
  exportScale: 2,
  exportHtmlLayout: "continuous",
  exportPaper: DEFAULT_PRINT_SETUP.paper,
  exportOrientation: DEFAULT_PRINT_SETUP.orientation,
  exportHeadingPageBreak: DEFAULT_PRINT_SETUP.headingPageBreak,
  exportMarginTopMm: DEFAULT_PRINT_SETUP.marginTopMm,
  exportMarginRightMm: DEFAULT_PRINT_SETUP.marginRightMm,
  exportMarginBottomMm: DEFAULT_PRINT_SETUP.marginBottomMm,
  exportMarginLeftMm: DEFAULT_PRINT_SETUP.marginLeftMm,
  exportHeaderFooter: DEFAULT_PRINT_SETUP.headerFooter,
  loggingEnabled: false,
  loggingGeneration: 0,
  verboseLogging: false,
  autoCheckUpdates: true,
}

/** Legacy keys are pixels; canonical point keys are never migrated twice. */
export type StoredSettings = Partial<UserSettings> & { fontSize?: number; elementSpacing?: unknown }

export function sanitizeSettings(raw: StoredSettings | null | undefined): UserSettings {
  if (!raw || typeof raw !== "object") return DEFAULT_SETTINGS
  const theme: AppTheme =
    raw.theme === "light" || raw.theme === "dark" || raw.theme === "system"
      ? raw.theme
      : DEFAULT_SETTINGS.theme

  const storedSize = raw.fontSizePt ?? (typeof raw.fontSize === "number" ? raw.fontSize * 0.75 : undefined)
  const fontSizePt = typeof storedSize === "number" && Number.isFinite(storedSize)
    ? Math.max(FONT_SIZE_MIN, Math.min(FONT_SIZE_MAX, storedSize))
    : DEFAULT_SETTINGS.fontSizePt

  const fontFamily = typeof raw.fontFamily === "string" && raw.fontFamily.trim().length > 0
    ? raw.fontFamily.trim()
    : DEFAULT_SETTINGS.fontFamily

  const chineseFontFamily = typeof raw.chineseFontFamily === "string" && raw.chineseFontFamily.trim()
    ? raw.chineseFontFamily.trim() : fontFamily
  const westernFontFamily = typeof raw.westernFontFamily === "string" && raw.westernFontFamily.trim()
    ? raw.westernFontFamily.trim() : fontFamily
  const paragraphIndent = raw.paragraphIndent === 2 || raw.paragraphIndent === 4 ? raw.paragraphIndent : 0

  const lineHeight = typeof raw.lineHeight === "number" && !Number.isNaN(raw.lineHeight)
    ? Math.max(LINE_HEIGHT_MIN, Math.min(LINE_HEIGHT_MAX, Math.round(raw.lineHeight * 10) / 10))
    : DEFAULT_SETTINGS.lineHeight

  const tabSize: TabSize = raw.tabSize === 4 ? 4 : 2

  const defaultMode: DefaultEditorMode =
    raw.defaultMode === "source" ? "source" : "live"

  const spellcheck = Boolean(raw.spellcheck)

  // settings.json written before the toggles existed has no `autoPair` (and a
  // hand-edited file may carry only some of the three): booleanize every flag
  // so `undefined` never reaches the engine's compartment. The fallback for each
  // flag is the engine constant — one source of truth for the defaults.
  const storedAutoPair: Partial<AutoPairOptions> = raw.autoPair ?? {}
  const flag = (value: boolean | undefined, fallback: boolean): boolean =>
    typeof value === "boolean" ? value : fallback
  const autoPair: AutoPairOptions = {
    brackets: flag(storedAutoPair.brackets, DEFAULT_AUTO_PAIR.brackets),
    quotes: flag(storedAutoPair.quotes, DEFAULT_AUTO_PAIR.quotes),
    markdownSyntax: flag(storedAutoPair.markdownSyntax, DEFAULT_AUTO_PAIR.markdownSyntax),
  }

  const locale: StoredLocale =
    raw.locale === "auto" || raw.locale === "en" || raw.locale === "zh" ? raw.locale : "auto"

  const exportWidth = typeof raw.exportWidth === "number" && Number.isFinite(raw.exportWidth)
    ? Math.max(EXPORT_WIDTH_MIN, Math.min(EXPORT_WIDTH_MAX, Math.round(raw.exportWidth)))
    : EXPORT_WIDTH_DEFAULT

  // Only the three density steps the native exporter understands; anything else
  // (hand-edited JSON, older builds) falls back to the Retina-safe default.
  const exportScale: ExportScale =
    raw.exportScale === 1 || raw.exportScale === 2 || raw.exportScale === 3
      ? raw.exportScale
      : 2

  const print = sanitizePrintSetup({
    paper: raw.exportPaper,
    orientation: raw.exportOrientation,
    headingPageBreak: raw.exportHeadingPageBreak,
    marginTopMm: raw.exportMarginTopMm,
    marginRightMm: raw.exportMarginRightMm,
    marginBottomMm: raw.exportMarginBottomMm,
    marginLeftMm: raw.exportMarginLeftMm,
    headerFooter: raw.exportHeaderFooter === true,
    printBackgrounds: DEFAULT_PRINT_SETUP.printBackgrounds,
  })

  // Strictly `=== true`: the value can arrive from hand-edited JSON or an older
  // build, and Rust's `as_bool()` rejects the string "true" the same way. A
  // truthy coercion here would let TS and Rust disagree about the same file.
  const loggingEnabled = raw.loggingEnabled === true
  const loggingGeneration = typeof raw.loggingGeneration === "number"
    && Number.isSafeInteger(raw.loggingGeneration) && raw.loggingGeneration >= 0
    ? raw.loggingGeneration
    : 0
  const verboseLogging = raw.verboseLogging === true
  const autoCheckUpdates = raw.autoCheckUpdates !== false

  return {
    theme,
    fontSizePt,
    fontFamily,
    chineseFontFamily,
    westernFontFamily,
    paragraphIndent,
    documentLineGrid: sanitizeDocumentLineGrid(raw.documentLineGrid),
    elementSpacingPt: sanitizeElementSpacing(raw.elementSpacingPt ?? raw.elementSpacing, raw.elementSpacingPt === undefined && raw.elementSpacing !== undefined),
    objectTypography: sanitizeObjectTypography(raw.objectTypography),
    headingTypography: sanitizeHeadingTypography(raw.headingTypography),
    paragraphAlignment: ALIGNMENTS.find(value => value === raw.paragraphAlignment) ?? 'left',
    paragraphLineSpacing: sanitizeParagraphSpacing(raw.paragraphLineSpacing, lineHeight),
    lineHeight,
    tabSize,
    defaultMode,
    compactMode: typeof raw.compactMode === "boolean" ? raw.compactMode : DEFAULT_SETTINGS.compactMode,
    spellcheck,
    autoPair,
    locale,
    exportWidth,
    exportScale,
    exportHtmlLayout: raw.exportHtmlLayout === "paged" ? "paged" : DEFAULT_SETTINGS.exportHtmlLayout,
    exportPaper: print.paper,
    exportOrientation: print.orientation,
    exportHeadingPageBreak: print.headingPageBreak,
    exportMarginTopMm: print.marginTopMm,
    exportMarginRightMm: print.marginRightMm,
    exportMarginBottomMm: print.marginBottomMm,
    exportMarginLeftMm: print.marginLeftMm,
    exportHeaderFooter: print.headerFooter,
    loggingEnabled,
    loggingGeneration,
    verboseLogging,
    autoCheckUpdates,
  }
}

export function loggingGenerationAfterChange(current: UserSettings, next: UserSettings): number {
  return current.loggingEnabled === next.loggingEnabled
    ? current.loggingGeneration
    : current.loggingGeneration + 1
}

/** Change detection for the hot-apply path: a settings save only reconfigures
 * mounted views when a toggle actually flipped. Derived from the engine
 * constant's declared keys, so a fourth toggle cannot silently skip the hot
 * apply (it would still need a UI field, but it can no longer be forgotten here). */
const AUTO_PAIR_KEYS = Object.keys(DEFAULT_AUTO_PAIR) as ReadonlyArray<keyof AutoPairOptions>

export function sameAutoPair(a: AutoPairOptions, b: AutoPairOptions): boolean {
  return AUTO_PAIR_KEYS.every(key => a[key] === b[key])
}

export function parseSettings(json: string): UserSettings {
  try {
    const parsed = JSON.parse(json)
    return sanitizeSettings(parsed)
  } catch {
    return DEFAULT_SETTINGS
  }
}

/** Wraps a font family name as a single quoted CSS font-family token. */
export function cssFamily(name: string): string {
  return `'${name.replace(/'/g, "\\'")}'`
}

/** Returns the family whose cssFamily(name) equals value, else null. */
export function familyFromCssValue(
  value: string,
  families: readonly string[],
): string | null {
  return families.find(family => cssFamily(family) === value) ?? null
}
