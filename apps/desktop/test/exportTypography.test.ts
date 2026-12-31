import { describe, expect, it, vi } from "vitest"
import { exportTypographyCss } from "../src/exportTypography"
import { DEFAULT_SETTINGS, sanitizeSettings } from "../src/settings"
import type { ResolveWordFonts } from "../src/wordFontMetrics"

const fonts = { chineseFontFamily: "'FangSong'", westernFontFamily: "'Times New Roman'" }
const settings = sanitizeSettings({
  ...DEFAULT_SETTINGS, ...fonts, fontSizePt: 12, paragraphLineSpacing: { kind: "oneAndHalf" },
  headingTypography: { ...DEFAULT_SETTINGS.headingTypography, h1: { ...DEFAULT_SETTINGS.headingTypography.h1,
    ...fonts, fontSizePt: 15, paragraphLineSpacing: { kind: "single" } } },
  documentLineGrid: { ...DEFAULT_SETTINGS.documentLineGrid, enabled: true, pitchPt: 15.6 },
})

describe("export font measurements", () => {
  it("shares the native font ratio within one snapshot and scales each target before grid alignment", async () => {
    const resolve = vi.fn<ResolveWordFonts>(async names => names.map(name => ({
      kind: "resolved" as const, requestedFamily: name, family: name, postScriptName: name,
      singleLineEm: name === "FangSong" ? 1.3 : 1.15, source: "fontTables" as const, cjkAdjusted: name === "FangSong",
    })))
    const css = await exportTypographyCss(settings, resolve, new AbortController().signal)
    expect(resolve).toHaveBeenCalledExactlyOnceWith(["FangSong", "Times New Roman"])
    expect(css).toContain("font-size:12pt;line-height:23.4pt")
    expect(css).toContain("font-size:15pt;line-height:31.2pt")
    await exportTypographyCss(settings, resolve, new AbortController().signal)
    expect(resolve).toHaveBeenCalledTimes(2)
  })

  it("cancels while native metrics are still pending", async () => {
    const controller = new AbortController()
    const pending = exportTypographyCss(settings, () => new Promise(() => {}), controller.signal)
    controller.abort()
    await expect(pending).rejects.toMatchObject({ name: "AbortError" })
  }, 1500)

  it("quotes hand-edited font names and skips native measurements for fixed heights", async () => {
    const resolve = vi.fn<ResolveWordFonts>()
    const css = await exportTypographyCss({
      ...DEFAULT_SETTINGS, chineseFontFamily: "'A, B',serif", westernFontFamily: "bad;}</style><script>test</script>",
      paragraphLineSpacing: { kind: "exact", pt: 19.75 },
    }, resolve, new AbortController().signal)
    expect(css).not.toContain("<")
    expect(css).toContain("local('A, B')")
    expect(css).toContain("line-height:19.75pt")
    expect(resolve).not.toHaveBeenCalled()
  })
})
