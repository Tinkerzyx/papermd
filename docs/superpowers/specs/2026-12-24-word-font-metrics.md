# Word-compatible body font metrics

Status: implemented for the local macOS editor. The user requested a small
adapter with measurements from their installed Word, rather than a universal
font-size multiplier or a complete office layout engine.

## Sources and model

- [LibreOffice Word/CJK compatibility documentation](https://help.libreoffice.org/latest/en-US/text/shared/optionen/01041000.html)
  describes conditional CJK adjustment based on OS/2 code pages.
- [LibreOffice `CalcAscent`](https://github.com/LibreOffice/core/blob/master/sw/source/core/text/itrform2.cxx#L779)
  implements the conditional 127/100 adjustment (tdf#129808), excluding active
  grid snapping. This is a compatibility implementation, not a complete public
  specification of Word for Mac.
- [gdtools font metrics](https://davidgohel.github.io/gdtools/reference/font_line_metrics.html)
  describes Windows/Word ascent, descent and external leading from font tables.

The native adapter reads `head`, `hhea` and `OS/2` through CoreText. CJK
classification uses CP932/936/949/950, independent of the family name. For CJK
faces, it uses `(hheaAscender - hheaDescender) / unitsPerEm * 1.3` as the
single-line ratio and excludes `hhea.lineGap`. OS/2 Win and Typo heights do not
replace hhea on this path. Latin faces retain the previous USE_TYPO_METRICS /
Win plus non-negative external-leading logic.

The former FangSong-only fitted coefficient and the generic 1.27 path were
removed after broader native Word probes. The model now has no per-family
height coefficients. The installed FangSong, FangSong_GB2312, SimSun and SimHei
share hhea ascent/descent 220/-36 at unitsPerEm 256, so the common rule gives
1.3 em for all four; this is a result of their metrics, not a name allowlist.

Independent source corroboration:
[office2pdf CJK metric investigation](https://github.com/developer0hye/office2pdf/issues/1638)
and [word_line_metrics_em](https://github.com/developer0hye/office2pdf/blob/main/crates/office2pdf/src/render/typst_gen_text.rs)
distinguish gap-free hhea from OS/2 Win using Yu Gothic / Yu Mincho probes.
LibreOffice's 1.27 acts on its internally resolved text height, including its
own conditional leading policy; copying that constant onto a different base
is not equivalent to following the full LibreOffice pipeline.

Times New Roman uses its actual CoreText-resolved font tables, including hhea
lineGap 87 at unitsPerEm 2048: 1.14990234375 em. The Word application bundle also
contains an older Times face with different metrics, so reading an arbitrary
same-named font file is insufficient.

## Native Word measurement

Renderer: Microsoft Word for Mac 16.118 (16.118.26121439), local print-quality PDF
export. Fixtures have explicit point sizes, matching paragraph-mark fonts,
native auto line spacing, zero paragraph gaps, no active document grid and
compatibility mode 15. Each measured group repeats identical text with manual
line breaks. PDF embedded font names confirm FangSong and TimesNewRomanPSMT.
Baseline advance is (first baseline - last baseline)/(line count - 1), in PDF
points. Repeated identical text avoids glyph-box changes masquerading as pitch.

Initial samples use FangSong and Times New Roman at 9/12/18 pt and
1/1.5/2 multiples; holdout samples use 13.5/24 pt. Additional samples cover
SimSun, SimHei, Microsoft YaHei and DengXian at 9/12/18 pt and all three
multiples. A Yu Gothic Japanese-text probe at 12 pt separates hhea from Win
metrics and excludes glyph fallback by checking embedded PDF faces.

| Font at 12 pt | Word Single | Word 1.5 | Word Double |
| --- | ---: | ---: | ---: |
| FangSong / SimSun / SimHei | 15.54 pt | 23.34 pt | 31.08 pt |
| Microsoft YaHei | 20.58 pt | 30.90 pt | 41.16 pt |
| DengXian | 16.32 pt | 24.36 pt | 32.46 pt |
| Yu Gothic | 17.22 pt | 25.80 pt | 34.38 pt |
| Times New Roman | 13.86 pt | 20.70 pt | 27.60 pt |

The unified model's maximum absolute average-pitch error across all 69 cases
is 0.24 pt; the regression bound is 0.25 pt. Most cases differ by less than
0.1 pt. This is deliberately less exact than the former FangSong-only fitted
profile in exchange for a shared, table-driven rule. Individual PDF line
coordinates are quantized (often in 0.24 pt steps); these figures do not imply
identical glyph positions, exact first-line baseline placement or a complete
model of Word's rounding. An initial bilingual 12 pt sample produced the same
measured pitch as FangSong.

The measured values are retained in `apps/desktop/test/fixtures/wordMacLineMetrics*.json` and
`wordMacCjkLineMetrics.json` (all 69 cases).
Rust tests check original, holdout and cross-font probes separately, plus
synthetic hhea/Win disagreement and non-zero-gap boundaries. The local-only ignored
test `installed_calibration_fonts_resolve_to_verified_metrics` checks actual
native family resolution and is run explicitly on the delivery machine.
Browser harness tests inject the verified native outcomes; they test the CSS/IPC
application path, not a second independent implementation of font extraction.

## Runtime and limits

Native metadata requests accept family names only, run off the UI thread and
cache up to 32 successful results per process. Missing or substituted fonts are
unavailable. Newly installed/replaced fonts may require reopening the app to
invalidate successful cached metadata. No new font or office runtime dependency
is added. Windows/Linux explicitly retain the browser fallback in this phase.

Point preferences and Word's native auto/exact/atLeast export rules are unchanged.
Preview multiples use the largest resolved height of the configured Chinese and
Western faces, matching the existing bilingual paragraph-wide baseline policy.
This is not per-visual-line font-run layout: pure Latin lines with a different,
taller configured Chinese font can retain the bilingual baseline. Mixed sizes,
bold/italic runs, variable fonts, unusual fallback scripts, equation baselines, page layout and
Word document grids are not covered by the measured parity claim.

Failed native measurement retains browser rendering, logs the degraded state
and shows a localized settings hint. Disposed appearance effects reject stale
native results; browser font-loading events cannot overwrite resolved native
metrics. Fixed point line heights remain literal point lengths.
