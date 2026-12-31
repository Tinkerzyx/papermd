# Paper mathematics implementation

Design: [Markdown paper mathematics](../specs/2026-12-14-paper-math-design.md).

1. Add failing regression examples for GFM cell formulas, the supplied tag/label expression, forward references, duplicates and incremental numbering.
2. Add the lazy MathJax renderer, per-view equation worker, version guards and a Markdown equation-reference node.
3. Connect block/inline math, cell display/editing and export to the shared renderer and equation semantics.
4. Verify engine and desktop contracts, real-browser layout/interaction, IME and stale-result handling, production build and typing-performance checks.
5. Build a macOS app, quit normally, replace the Applications bundle, register and launch. Preserve user data.
