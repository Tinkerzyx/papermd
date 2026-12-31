# Independent Live Element Spacing

Status: approved by the user on 2026-12-22.

Settings > Editor keeps Body Typography and adds paragraph-before/after values.
A separate Independent Elements group exposes before/after values for H1-H6,
standalone formulas, tables, images, table captions and figure captions. Values
are nonnegative CSS pixels. Adjacent sides add, including image/caption and
caption/table boundaries. Automatic wrapping does not repeat block spacing.
Manual body lines remain natural paragraphs under the existing writing policy.

Defaults preserve the current presentation: zero for body/headings/images/table
captions, 4 px on each display-formula side, 0.8 em on each table side, and 8 px
before figure captions. Persisted null overrides retain these legacy defaults,
including table spacing that follows font size; editing a number stores explicit
pixels. Invalid or missing persisted fields safely restore their own defaults.
Untouched standalone-inline formula lines retain their previous zero spacing;
explicit formula overrides apply to both standalone inline and display formulas.

Spacing is a Live projection. Source, Markdown bytes, clipboard, export settings,
table-cell padding and inline math remain independent. The engine owns semantic
line classification; desktop owns style values, settings UI and persistence.
Whitespace stays inside measured outer editor boxes, not table/image content,
and does not introduce vertical margins on CodeMirror block decorations.
Geometry-bearing line classes come from the direct progressive StateField.
Far navigation temporarily retains its source/selection identity until parsing
and layout settle, and relinquishes control on manual scrolling or editing.

Validation must demonstrate independent changes, adjacent addition, wrapped
paragraphs/headings/captions, preserved defaults at multiple font sizes, source
preservation, Source/Live transitions, selection/caret correctness, live settings
updates, image/math async sizing and large-document input performance. Deliver
the tested macOS application using the root installation contract.
