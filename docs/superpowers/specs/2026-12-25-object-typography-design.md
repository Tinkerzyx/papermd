# Independent table contents and caption typography

Tables has complete typography groups for table contents and table captions;
Images has a complete figure-caption group and retains the image outside gaps.
Each group offers bilingual fonts, canonical pt size, alignment, the shared six
line rules/value, character indent and paragraph before/after gaps.

Nullable per-group overrides preserve the existing body-derived fonts, table
font scale, literal line pitch and centered captions. The legacy pitch is shown
as At least because inline formulas may expand it. Explicit rules use the same
cancellable natural/Word metrics as body and headings. Exact rules stay literal.

Table-content paragraph gaps are inside cell borders, beyond the existing cell
margins. They do not replace the table's outside element gaps. Caption paragraph
gaps continue to use elementSpacingPt, preserving one owner and additive edges.
Table alignment defaults to Follow column definitions, including header defaults;
an explicitly selected alignment overrides all columns in preview and every
export. It disables column alignment in both table toolbars. Restoring Follow
column definitions enables those controls and restores the authored markers.
Changing this preference preserves Markdown. Table and image counters and references
retain their current semantics.

Use unique control ids and labelled groups because two complete forms coexist
in Tables. Reuse shared font/layout fields, sanitization and cached font listing.
Word TableText, TableCaption and FigureCaption styles receive independent fonts,
point sizes, alignment, native line rules, character indents and paragraph gaps.
Table header repetition, inline editable math, numbering and REF fields remain.
