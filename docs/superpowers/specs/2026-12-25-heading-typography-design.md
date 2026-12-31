# Independent heading typography

Each of H1–H6 has its own Chinese/Western font, point size, alignment,
line-spacing rule and value, first-line character indent and paragraph gaps.
Preferences keeps these controls inside the corresponding Typography segment.
Reuse the body field controls and the existing heading gap settings; do not
change Markdown, heading discovery, chapter numbering or Source rendering.

Store nullable per-level font, size and line-spacing overrides. A missing field
resolves to the previous editor font, proportional size or literal line box.
This preserves existing documents and remains responsive to the old base size
until a heading override is selected. Explicit Single/Multiple rules use the
same natural-font/Word metrics as body paragraphs; fixed lengths remain pt.
Defaults display their effective legacy rule as Exactly. Existing heading
boldness and H6 color remain unchanged.

Use six CJK-restricted local font aliases and per-level CSS properties, with
cancellable font measurements and an explicit fallback hint. Word Heading1–6
styles consume the same resolved fonts, points, alignment, native line rule and
character indent. Preserve native outline levels and numbering/REF fields.
Keep the current additive paragraph gap calculation.

Validate legacy geometry, malformed preference handling, independent control
updates, bilingual glyph selection, wrapped headings, selection and caret
geometry, Source preservation, async stale/failure paths and OOXML styles.
