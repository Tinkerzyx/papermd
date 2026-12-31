# Compact Live Editing

Status: approved by the user on 2026-12-22.

The editor rail gains a `gap-vertical` switch. It defaults to enabled, persists
with application settings, and uses the existing hover appearance while checked.
It affects Live Preview only; Source always exposes the complete Markdown.

Structural blank lines remain in the source and clipboard. Live Preview folds
them without making them individual pointer or keyboard destinations. An active
empty input paragraph remains visible. Code, Mermaid, math, front matter and HTML
retain their internal blank lines. Existing list, quote and table key ownership
is preserved. Element padding and typography remain independent of source gaps.

In ordinary top-level prose, Enter creates a standard Markdown paragraph using
an invisible blank separator. Repeating Enter in the empty input paragraph does
not add more blank lines. Shift-Enter retains ordinary line-break behavior.
Backspace at a prose paragraph start, or Delete at its predecessor's end, merges
the two prose paragraphs across their hidden separator in one undoable edit.
Other block types retain their structural editing behavior.

The engine owns folding, semantic exclusions, selection mapping and edit plans.
Folding reuses progressive live-decoration construction and dirty ranges rather
than scanning or rewriting the document on each input. No cross-line atomic
ranges or CSS-hidden editor lines are introduced. Source changes, paste, undo,
reload and mode switches must preserve Markdown bytes unless an explicit editing
command changes them.

Validation covers source preservation, semantic exclusions, an active input row,
repeat Enter, selection/copy, directional navigation, paragraph merge and undo,
IME/read-only behavior, incomplete parsing, incremental/fresh equivalence,
viewport geometry, persistence and multiple tabs. The tested local app replaces
the installed application using the root delivery contract.
