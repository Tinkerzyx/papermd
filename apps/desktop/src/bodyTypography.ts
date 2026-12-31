import { isWindows } from "./platform"
import { gridHeightPublisher } from "./documentLineGrid"
import { paragraphLineCss } from './paragraphLayout'
import { observeBodyNaturalLineHeight } from './bodyNaturalLineHeight'
import type { ResolveWordFonts } from './wordFontMetrics'
import type { UserSettings } from "./settings"
import { cssFamily, FONT_FAMILY_PRESETS } from "./settings"

const GENERIC_FONTS = new Set(["serif", "sans-serif", "monospace", "system-ui", "-apple-system", "ui-monospace"])
const CJK_RANGE = "U+2E80-9FFF,U+F900-FAFF,U+FE10-FE1F,U+FE30-FE4F,U+FF00-FFEF,U+20000-323AF"

/** Parse a CSS family stack, including quoted names containing commas. */
function parseFamilies(stack: string): string[] {
  const names: string[] = []
  let name = ""
  let quote = ""
  for (let i = 0; i < stack.length; i++) {
    const c = stack[i]
    if (c === "\\" && i + 1 < stack.length) { name += stack[++i]; continue }
    if (quote) { if (c === quote) quote = ""; else name += c; continue }
    if (c === "'" || c === '"') { quote = c; continue }
    if (c === ",") { if (name.trim()) names.push(name.trim()); name = ""; continue }
    name += c
  }
  if (name.trim()) names.push(name.trim())
  return names
}

export function familyNames(stack: string): string[] {
  return parseFamilies(stack).filter(name => !GENERIC_FONTS.has(name))
}

// Keep persisted preset strings portable. CSS tries the stack in order, but
// DirectWrite and Word take a single concrete family for each script.
export function westernFontNames(stack: string): string[] {
  if (isWindows() && stack === FONT_FAMILY_PRESETS[1].value) return ["Cascadia Mono", "Consolas"]
  return familyNames(stack)
}

export function requestedFontFamilies(value: Pick<UserSettings, "chineseFontFamily" | "westernFontFamily">): string[] {
  const requested = [chineseFontNames(value.chineseFontFamily)[0], westernFontNames(value.westernFontFamily)[0]]
  return [...new Set(requested.filter((name): name is string => !!name))]
}

// Settings can contain hand-edited stacks. Only serialize family names, never raw CSS.
function quotedName(name: string): string {
  return cssFamily(name.replace(/[\\<>\n\r\f]/g, c => `\\${c.charCodeAt(0).toString(16)} `))
}

export function serializeFontStack(stack: string): string {
  return parseFamilies(stack).map(name => GENERIC_FONTS.has(name) ? name : quotedName(name)).join(",") || "sans-serif"
}

export function chineseFontNames(stack: string): string[] {
  if (isWindows()) {
    if (stack === FONT_FAMILY_PRESETS[0].value) return ["Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", ...familyNames(stack)]
    if (stack === FONT_FAMILY_PRESETS[1].value) return ["SimSun", ...westernFontNames(stack)]
    if (stack === FONT_FAMILY_PRESETS[2].value) return ["SimSun", "Songti SC", "Noto Serif CJK SC", ...familyNames(stack)]
  }
  const defaults = stack === FONT_FAMILY_PRESETS[0].value
    ? ["PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC"]
    : stack === FONT_FAMILY_PRESETS[2].value
      ? ["Songti SC", "SimSun", "Noto Serif CJK SC"] : []
  return [...defaults, ...familyNames(stack)]
}

export function bodyTypographyCss(settings: Pick<UserSettings, "chineseFontFamily">): string {
  return chineseFontFaceCss(settings.chineseFontFamily, "OMDBodyChinese")
}

export function chineseFontFaceCss(stack: string, alias: string): string {
  const sources = chineseFontNames(stack).map(name => `local(${quotedName(name)})`)
  if (!sources.length) return ""
  // Restrict the local alias to CJK glyphs, so even bilingual fonts cannot steal Latin text.
  return `@font-face{font-family:${alias};src:${sources.join(",")};unicode-range:${CJK_RANGE};font-display:swap}`
}

export function applyBodyTypography(settings: UserSettings, resolveWordFonts?: ResolveWordFonts): () => void {
  document.documentElement.style.setProperty('--omd-body-align', settings.paragraphAlignment === 'distribute' ? 'justify' : settings.paragraphAlignment)
  document.documentElement.style.setProperty('--omd-body-align-last', settings.paragraphAlignment === 'distribute' ? 'justify' : 'auto')
  document.documentElement.style.setProperty('--omd-body-line-height', paragraphLineCss(settings.paragraphLineSpacing))
  document.documentElement.dataset.bodyExactSpacing = String(settings.paragraphLineSpacing.kind === 'exact')
  const id = "omd-body-font-face"
  let style = document.getElementById(id)
  if (!style) { style = document.createElement("style"); style.id = id; document.head.appendChild(style) }
  style.textContent = bodyTypographyCss(settings)
  document.documentElement.style.setProperty("--omd-body-font-family", `OMDBodyChinese,${settings.westernFontFamily},${settings.chineseFontFamily}`)
  document.documentElement.style.setProperty("--omd-body-indent", `${settings.paragraphIndent}ic`)
  return observeBodyNaturalLineHeight(`OMDBodyChinese,${settings.westernFontFamily},${settings.chineseFontFamily}`, settings.fontSizePt, resolveWordFonts, requestedFontFamilies(settings), { onNaturalHeight: gridHeightPublisher("body", settings.documentLineGrid, settings.paragraphLineSpacing) })
}
