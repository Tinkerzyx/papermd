# Native Word chapter grid comparison

## Scope and method

Compare a grid-enabled DOCX opened in Word with the same text rendered by
the editor in WebKit. No document, preference or application changes were made.

The measured configuration used a 15.6 pt document grid,
12 pt FangSong body at native 1.5 spacing, and 15 pt and
14 pt FangSong_GB2312 H1/H2 at native single spacing; Times New Roman for Latin
text. Body and headings snap to the grid. Paragraph gaps in this sample are zero.

Microsoft Word for Mac actually opened the exported DOCX. Its local **Best for
printing** PDF export supplied the measurement data.
The PDF's embedded font names confirm the intended Chinese faces. Measurements
use character text matrices for baselines, not the apparent width of screenshot
selection backgrounds. Field updates were declined when opening the test copy.

The WebKit audit injects the saved preferences into the existing app harness,
uses installed local fonts, and renders the identical opening chapter text.
Its host font-metric resolver uses the existing calibrated FangSong table values;
it is a test host, not direct DOM inspection of the installed Tauri window.
The first-line baseline is measured with a zero-height inline baseline marker;
subsequent equal-font baselines use character-range vertical displacement to
avoid assigning a zero-width wrap-boundary marker to the previous visual line.
CSS geometry is converted to points only at the measurement boundary.

## Results

| Measured baseline distance | WebKit preview (pt) | Native Word PDF (pt) |
| --- | ---: | ---: |
| Body, mean across six consecutive intervals | 23.400 | 23.400 |
| H1 to H2 | 30.855 | 30.732 |
| H2 to first body line | 26.613 | 26.835 |
| First paragraph's last line to next paragraph's first line | 23.391 | 23.280 |

Word's individual body intervals alternate between 23.28 and 23.52 pt, averaging
23.40 pt over the six measured intervals. WebKit quantizes to subpixel positions.
The first paragraph wraps into six preview lines and seven Word lines because
the continuous editor and printed page have different available widths. Compare
baseline pitch and adjacent paragraph boundaries, not whole-paragraph height.

The opening headings and text are visually close in spacing. The two heading
boundary differences are below 0.23 pt in this sample. This does not establish
whole-document parity for formulas, tall inline content, other heading levels,
other fonts or page boundaries. Browser selection boxes and PDF character boxes
have different font bounds, so their empty rectangles are not used as a common
measure of visible glyph whitespace. No new global compensation is justified.

## Grid configuration

The editor stores 15.6 pt as a user-editable document preference independent
of font height. Export writes this
same pitch into Word's native section grid, preserving native paragraph spacing
and snap flags. Word remains responsible for actual pagination and grid layout.

Word can also express grid configuration through lines per page. Available text
height and requested line count determine a corresponding pitch. An explicit
pitch and a line-count-derived pitch are two ways to configure the same layout
parameter; changing the Word line count later can legitimately change its pitch.
The earlier native Word dialog investigation documents why a displayed 16.3 pt
need not replace an imported, effectively rendered 15.6 pt value.

## Measurement limitations

The disposable measurement artifacts are excluded from the repository.
Native accessibility inspection timed out after exporting the full chapter;
the completed PDF was measured directly. No subsequent Word document-grid dialog
change was applied in this investigation.

Related evidence: [Word grid dialog investigation](2026-12-25-word-grid-dialog-investigation.md).
Primary parameter definitions: [Microsoft line pitch](https://learn.microsoft.com/en-us/dotnet/api/documentformat.openxml.wordprocessing.docgrid.linepitch)
and [Word lines per page](https://learn.microsoft.com/en-us/office/vba/api/word.pagesetup.linespage).
