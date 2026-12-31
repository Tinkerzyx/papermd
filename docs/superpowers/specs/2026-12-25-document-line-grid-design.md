# Independent document line grid

Store a document typography grid separately from font metrics: enabled, pitchPt
(default 15.6), and independent body/H1-H6 snap choices. Existing settings migrate
to a disabled grid, preserving their appearance; snap choices default true.
Expose the document settings above element tabs and paragraph switches inside
Body and each heading tab. Keep other elements outside this first grid scope.

Keep natural font measurements unchanged. Grid geometry rounds the natural single
line height up to a pitch multiple before applying automatic line multiples;
minimum spacing is the larger of the rounded base and its explicit minimum.
Exact point spacing bypasses the grid. Compare headings in Word with a native
15.6 pt grid and cover the 12/14/15 pt boundaries.

Use Word section docGrid type lines with canonical points converted to twips.
Emit explicit paragraph snapToGrid for all paragraphs: only opted-in body and
headings snap; captions, math, images, code, tables and header/footer do not.
Keep native auto/minimum/exact spacing rules, numbering, references and editable
math. Do not bake preview grid lengths into exported fixed line spacing.

References: Microsoft Learn DocGrid/SnapToGrid and LibreOffice
sw/source/core/text/itrform2.cxx CalcRealHeight (tdf#164871) distinguish grid
geometry and normal font metrics. This is a continuous-editor line-pitch adapter,
not a paginated layout engine or character grid. Paragraph gaps stay additive
and independent. No Markdown or user document changes.
