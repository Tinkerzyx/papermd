# Native Word grid dialog and actual line pitch

## Result

No application code, font metrics, installed app or user preferences changed in
this investigation. All Word mutations targeted disposable files.

The exported sample stores docGrid linePitch=312, or 15.6 pt. Native Word's
Document Grid dialog shows 46 lines and 16.3 pt with a 12 pt Normal style.
This display does not represent the effective pitch used by the renderer.

## Native measurements

Word opened the original generated DOCX without accepting field updates, and
exported a local print-quality PDF before opening its grid dialog. The body
has explicit native 1.5 spacing and grid alignment. Eleven same-page baseline
intervals alternate 23.28 and 23.52 pt; the mean is 23.3890909091 pt. This agrees
with 15.6 * 1.5 = 23.4, not 16.3 * 1.5 = 24.45. Embedded FangSong_GB2312 and
Times New Roman faces confirm that the intended fonts were used.

Consecutive H3-H6 paragraphs use 14 pt single spacing and enabled grid snapping.
Their top coordinates are 407.602, 438.802, 470.002 and 501.202 pt, giving exactly
31.2 pt between corresponding lines. This is two 15.6 pt grid units, not two
16.3 pt units. Identical font and glyph metrics make these top differences
appropriate baseline differences too.

Next, the Document Grid dialog was opened and its unchanged settings accepted.
A separate DOCX copy and a second native print-quality PDF were saved. The
saved grid remains 312 twips, and all measured body intervals and first-heading
positions are identical. Simply opening and confirming the dialog did not
change the original grid in this test.

## Controlled default-style change

The page text height is (16838 - 907 - 907) / 20 = 751.2 pt. It admits roughly
48.15 grid units at 15.6 pt. The native dialog's maximum line-count control
changes with the document's Normal style, independently of the explicit size
of the visible body text:

| Normal style size | Visible body size | Stored pitch | Dialog maximum lines | Dialog lines | Dialog pitch |
| --- | --- | --- | --- | --- | --- |
| 12 pt | 12 pt | 15.6 pt | 46 | 46 | 16.3 pt |
| 10.5 pt | 12 pt | 15.6 pt | 52 | 48 | 15.6 pt |

The second sample changes only Normal's size and pins BodyText's run properties
to the original 12 pt values. Headings keep their explicit sizes. Its section
and grid are unchanged. Since 751.2 / 46 = 16.3304347826, the observed 16.3
is consistent with the dialog recalculating pitch after imposing its font-based
line-count limit. The renderer continues to honor the imported pitch. Word is
closed source: the exact internal minimum-pitch formula behind the 46/52
limits was not established, and no universal font multiplier is inferred.

## Open-source reference

LibreOffice separates page-grid controls from text layout:

- [Grid UI](https://github.com/LibreOffice/core/blob/master/sw/source/ui/misc/pggrid.cxx)
  links lines per page to available text height and pitch, tracks changes and
  recomputes the pitch when the user changes line count.
- [CalcRealHeight](https://github.com/LibreOffice/core/blob/master/sw/source/core/text/itrform2.cxx#L2147)
  rounds the actual line content height up to whole grid units, adjusts the
  ascent for extra space, then handles minimum/fixed and proportional spacing.
  The proportional-grid branch has distinct first-line behavior, and table
  cells have compatibility-dependent exceptions. It is not one font multiplier.
- [Microsoft docGrid linePitch](https://learn.microsoft.com/en-us/dotnet/api/documentformat.openxml.wordprocessing.docgrid.linepitch)
  defines section pitch in twentieths of a point and describes exact spacing
  and paragraph snap overrides.

The current editor is a continuous line-pitch projection, not a complete Word
page/grid layout engine. Keep section grid, paragraph choices, content metrics,
first-line/baseline placement, and paragraph gaps as separate responsibilities.
Do not replace the stored 15.6 pitch with a dialog-derived 16.3 value or change
font compensation to match the dialog display. Future compatibility work needs
separate measurements for first lines, tall/mixed runs and other fonts.
