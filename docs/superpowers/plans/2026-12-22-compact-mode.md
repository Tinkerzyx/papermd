# Compact Mode Implementation

Design: [Compact Live Editing](../specs/2026-12-22-compact-mode-design.md).

1. Add focused engine regression coverage and the opt-in engine configuration.
2. Fold structural gaps through the existing progressive decoration builder;
   retain the active input paragraph and all literal-region whitespace.
3. Add source-backed caret normalization and ordinary paragraph commands after
   the existing structural Enter owners. Preserve clipboard and undo semantics.
4. Persist the default-on desktop setting, synchronize all editor states and
   add the accessible rail switch with localized descriptions.
5. Exercise real-browser geometry, keyboard editing, selection, special blocks,
   mode changes and persistence. Update manual QA, run quality/domain checks and
   the performance gate, then build and install the macOS application.
