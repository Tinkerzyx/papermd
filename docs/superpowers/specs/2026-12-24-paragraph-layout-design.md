# Body Paragraph Layout

Approved by the user: add left, centered, right, justified and distributed body
alignment and Word-style single, 1.5, double, minimum, exact and multiple line
spacing. Existing numeric line heights migrate to an explicit multiple. Existing
global line height remains the inherited baseline for non-body elements.

Paragraph before/after stays in canonical points with additive adjacent sides.
Point modes store points and export native Word exact/atLeast twip boundaries;
multiple modes export automatic line spacing in 240ths. Preview uses CSS line
boxes; font metrics and large inline content can differ from Word. Fixed spacing
can overlap tall contents. Alignment and spacing apply only to body paragraphs,
leaving headings, tables, standalone math, images and captions independent.

Validate migration, persistence, CSS geometry, unchanged source, all modes and
native Word style properties. Run release gates and install the validated macOS
bundle through the root delivery flow.
