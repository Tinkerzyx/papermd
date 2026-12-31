# Native Word Export Implementation

Design: [Native Word Export and Point Typography](../specs/2026-12-24-word-export-design.md).

1. Migrate canonical typography and spacing to points; prove legacy visual parity
   and idempotent persistence before changing export behavior.
2. Build an engine-owned document model, shared chapter semantics and a lazy
   DOCX writer with editable math, native numbering/bookmarks/references, tables,
   images, review color and additive spacing.
3. Add a scoped opaque native save target and validated atomic DOCX write,
   localized menus, command palette entry and cancellable export orchestration.
4. Test package contents and failure/cancellation paths, real browser geometry,
   and actual Word editing/field updates. Inspect a rendered sample and measure
   input performance. Run required release checks, then install and launch.

Completed locally on 2026-12-24: canonical point migration, native DOCX model and
worker writer, opaque native destinations, menus and cancellation are implemented.
Release verification, relevant browser suites, nine performance gates and native
Word editing/field updates passed. The macOS bundle was replaced, registered and
launched, and its native export of a local-image fixture passed. Existing user
documents were preserved; a structural figure separator issue in the current
paper was diagnosed using a temporary in-memory copy only.
