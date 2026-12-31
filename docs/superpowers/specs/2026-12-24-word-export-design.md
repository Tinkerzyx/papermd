# Native Word Export and Point Typography

Status: approved by the user on 2026-12-24.

Typography uses points as its canonical stored and calculated length unit.
Legacy pixel settings migrate once at 0.75 pt per CSS px without rounding away
their appearance. Preview emits point-valued CSS; DOCX consumes the same point
values. Indentation remains character-based and line spacing remains a multiple.

The engine produces a complete export snapshot from its existing semantic tree
and readers, never from the viewport DOM or a second Markdown dialect. A lazy
DOCX writer creates editable OMML for inline, display and table-cell formulas,
native tables, embedded images, heading styles and character/paragraph styles.
Export is cancellable and must not block input while packaging the document.

Figure, table and equation counters are independent, chapter-based Word SEQ
fields. Manual TeX tags do not override exported numbering; explicit unnumbered
expressions stay unnumbered. Preserve label identity through legal bookmarks
and use native REF fields, including cached first-open results. Chapter headings
use native outline numbering; strip equivalent handwritten prefixes in the
export projection only. Source Markdown stays unchanged.

Compact output contains no source separator paragraphs. Natural body lines
become paragraphs. Adjacent before/after sides add through explicit edge layout;
Word's paragraph maximum rule must not change that sum. Table headers repeat
across pages. Wide tables may enter horizontal margins; images and captions
prefer the same page without hard grouping. Bitmap/vector charts remain images.
Review additions retain dark red text without tracked-change records. Literature
citations and links are plain visible text, with no citation manager fields.

Unsupported formulas or unresolved/duplicate object references fail with source
locations rather than silently rasterizing math or guessing targets. Exported
Word edits are independent of future Markdown exports.

Native writes use a short-lived opaque target minted only by the Rust save
picker. Validate the DOCX container and bounded bytes, revalidate window/target
authority, then atomically replace the chosen destination. No general raw-path
binary write command or renderer-created authority is introduced.

Verify legacy migration/idempotence, preview geometry, DOCX package structures,
Word formula editing, field updates and source-backed UI flow. Build and replace
the local application according to the root delivery contract after validation.
