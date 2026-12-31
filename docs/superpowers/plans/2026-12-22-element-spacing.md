# Independent Element Spacing Implementation

Design: [Independent Live Element Spacing](../specs/2026-12-22-element-spacing-design.md).

1. Capture current default geometry and add focused settings/renderer regressions.
2. Add a bounded, independently sanitized spacing override model and localized
   numeric settings controls without growing the settings composition module.
3. Reuse engine-owned body, heading, formula and caption classification. Replace
   hardcoded spacing with additive measured outer spacing, retaining defaults.
4. Request editor remeasurement on appearance changes without changing source
   or reconfiguring the parser/MathJax index.
5. Exercise browser geometry, wrapped content, source modes, selection, async
   images/formulas and the existing editor flows. Run the release checks and
   performance gates, then build and install the macOS app.
