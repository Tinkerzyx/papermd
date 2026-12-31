import { browserNaturalHeightPt, resolvedLineEm } from "./bodyNaturalLineHeight"
import { chineseFontFaceCss, requestedFontFamilies, serializeFontStack } from "./bodyTypography"
import { gridLineHeightPt, snapsToGrid, type GridTarget } from "./documentLineGrid"
import { resolveElementSpace, type ElementSpacingKind } from "./elementSpacing"
import { HEADING_LEVELS, resolveHeadingTypography, type ResolvedHeadingTypography } from "./headingTypography"
import { getGlobalLogger } from "./logger"
import { OBJECT_TEXT_KINDS, resolveObjectTypography, type ObjectTextKind } from "./objectTypography"
import { paragraphLineCss } from "./paragraphLayout"
import type { UserSettings } from "./settings"
import type { ResolveWordFonts } from "./wordFontMetrics"

type TextTarget = GridTarget | ObjectTextKind
const OBJECT_SELECTORS = {
  tableText: ":is(th,td)",
  tableCaption: ".omd-indexed-table figcaption",
  figureCaption: ".omd-indexed-figure figcaption",
}

/** Resolve a snapshot, including offscreen headings. The receiving WebView
 * does not have the editor's CSS variables or access to native font metrics. */
export async function exportTypographyCss(
  settings: UserSettings, resolveFonts: ResolveWordFonts | undefined, signal: AbortSignal,
): Promise<string> {
  signal.throwIfAborted()
  const measure = exportMeasurements(resolveFonts, signal)
  const space = (kind: ElementSpacingKind) => resolveElementSpace(settings.elementSpacingPt, kind, settings.fontSizePt)
  const faces = new Set<string>()
  const rules: Promise<string>[] = []
  const table = space("table"), image = space("image")

  function addText(target: TextTarget, selector: string, alias: string, value: ResolvedHeadingTypography,
    before: number, after: number, documentAlignment = false) {
    faces.add(chineseFontFaceCss(value.chineseFontFamily, alias))
    const family = [alias, serializeFontStack(value.westernFontFamily), serializeFontStack(value.chineseFontFamily)].join(",")
    const isHeading = target.startsWith("h")
    const height = lineHeight(settings, target, value, family, measure)
    const distribute = value.paragraphAlignment === "distribute"
    const align = documentAlignment ? "" : `text-align:${distribute ? "justify" : value.paragraphAlignment};text-align-last:${distribute ? "justify" : "auto"};`
    const exactMath = value.paragraphLineSpacing.kind === "exact" ? `
${selector} mjx-container:not([display]){display:inline-block;max-height:0;overflow:visible;vertical-align:middle}
${selector} mjx-container:not([display])>svg{vertical-align:top!important;transform:translateY(-50%)}` : ""
    rules.push(height.then(line => `${selector}{font-family:${family};font-size:${value.fontSizePt}pt;line-height:${line};
${isHeading ? "font-weight:700;" : ""}${align}text-indent:${value.paragraphIndent}ic;${spacing(before, after)}}${exactMath}`))
  }

  addText("body", "p:where(.omd-body)", "OMDBodyChinese", settings, space("body").before, space("body").after)
  for (const level of HEADING_LEVELS) {
    const { before, after } = space(level)
    addText(level, level, `OMDHeadingChinese${level}`, resolveHeadingTypography(settings, level), before, after)
  }
  for (const kind of OBJECT_TEXT_KINDS) {
    const value = resolveObjectTypography(settings, kind)
    const preference = settings.objectTypography[kind]
    const alias = preference.chineseFontFamily === null && preference.westernFontFamily === null
      ? "OMDBodyChinese" : `OMDObjectChinese${kind}`
    // Captions touch the object, so apply both adjacent sides exactly once.
    const before = kind === "figureCaption" ? image.after : kind === "tableText" ? CELL_PADDING_PT : 0
    const after = kind === "tableCaption" ? table.before : kind === "tableText" ? CELL_PADDING_PT : 0
    addText(kind, OBJECT_SELECTORS[kind], alias, value, before + value.beforePt, after + value.afterPt, value.documentAlignment)
  }

  const textRules = await waitForStyles(rules, signal)
  signal.throwIfAborted()
  const formula = space("formula")
  const inline = settings.elementSpacingPt.formula
  const authoredColumns = settings.objectTypography.tableText.paragraphAlignment === null
    ? [
        "th:not([align]){text-align:center}",
        ...["left", "right", "center"].map(align => `:is(th,td)[align="${align}"]{text-align:${align}}`),
      ].join("\n")
    : ""
  return `${[...faces].join("\n")}
body{font-family:OMDBodyChinese,${serializeFontStack(settings.westernFontFamily)},${serializeFontStack(settings.chineseFontFamily)};font-size:${settings.fontSizePt}pt;line-height:${settings.lineHeight}}
${textRules.join("\n")}
${authoredColumns}
.omd-display-math{display:flow-root;break-inside:avoid;${spacing(formula.before, formula.after)}}
.omd-standalone-math{text-indent:0;${spacing(inline.before ?? 0, inline.after ?? 0)}}
.omd-image-line{text-align:center;${spacing(image.before, image.after)}}
.omd-indexed-figure{${spacing(image.before, 0)}}
:is(.omd-indexed-figure,.omd-image-line)>img{display:block;margin:0 auto}
.omd-indexed-table{${spacing(0, table.after)}}
.omd-indexed-table>table{margin:0}
.omd-indexed-table:not(.omd-page-continued)>table:first-child{margin-top:${table.before}pt}
.omd-indexed-table{display:flow-root}
.omd-page-continues{padding-bottom:0}
.omd-page-continued{padding-top:0;text-indent:0}`
}

// The platform lookup itself is not cancellable. Release the export slot
// immediately and ignore any late completion from the abandoned snapshot.
async function waitForStyles(rules: Promise<string>[], signal: AbortSignal): Promise<string[]> {
  let cancel: () => void
  const interrupted = new Promise<never>((_, reject) => {
    cancel = () => reject(signal.reason)
    if (signal.aborted) cancel()
    else signal.addEventListener("abort", cancel, { once: true })
  })
  try {
    return await Promise.race([Promise.all(rules), interrupted])
  } finally {
    signal.removeEventListener("abort", cancel!)
  }
}

// Matches the editor's cell inset, independent of user paragraph spacing.
const CELL_PADDING_PT = 4.5
function spacing(before: number, after: number): string {
  return `margin:0;padding-top:${before}pt;padding-bottom:${after}pt;`
}

async function lineHeight(
  settings: UserSettings, target: TextTarget, value: ResolvedHeadingTypography, family: string,
  measure: ReturnType<typeof exportMeasurements>,
): Promise<string> {
  const spacing = value.paragraphLineSpacing
  const object = target === "tableText" || target === "tableCaption" || target === "figureCaption"
  if (object && !settings.objectTypography[target].paragraphLineSpacing && "pt" in spacing) return `${spacing.pt}pt`
  if (spacing.kind === "exact") return paragraphLineCss(spacing)
  const pt = await measure(value, family, target.startsWith("h") ? 700 : 400)
  const grid = settings.documentLineGrid
  if (!object && snapsToGrid(target, grid, spacing)) return `${gridLineHeightPt(pt, spacing, grid.pitchPt)}pt`
  return paragraphLineCss(spacing, `${pt}pt`)
}

/** Cache ratios, not heights. A heading can use the same fonts at a different
 * point size. Discard the cache after this export, including failed lookups. */
function exportMeasurements(resolveFonts: ResolveWordFonts | undefined, signal: AbortSignal) {
  const ratios = new Map<string, Promise<number | null>>()
  async function ratio(requested: string[]) {
    if (!resolveFonts || !requested.length) return null
    try {
      return resolvedLineEm(await resolveFonts(requested), requested)
    } catch (error) {
      signal.throwIfAborted()
      getGlobalLogger().warn("typography", `Export falling back to browser font metrics: ${String(error)}`)
      return null
    }
  }
  return async (value: ResolvedHeadingTypography, family: string, weight: number) => {
    const requested = requestedFontFamilies(value)
    const key = JSON.stringify(requested)
    if (!ratios.has(key)) ratios.set(key, ratio(requested))
    const em = await ratios.get(key)
    signal.throwIfAborted()
    if (em != null) return value.fontSizePt * em
    await document.fonts?.ready
    signal.throwIfAborted()
    const pt = browserNaturalHeightPt(family, value.fontSizePt, weight)
    if (pt === null) throw new Error("Cannot measure natural line height for export")
    return pt
  }
}
