# Markdown paper mathematics

Approved scope: MathJax mathematical display, GFM table mathematics, equation numbering and references. Word export and full LaTeX document compilation are deferred.

- Preserve Markdown and TeX bytes. Render through a lazy MathJax 4 TeX/AMS/newcommand/configmacros to SVG pipeline; bundle selected modules and font paths locally for offline use.
- Give each display-math block a continuous document number. Preserve explicit `\tag` / `\tag*`; suppress automatic numbering with `\notag`, `\nonumber` or starred equation environments. Initial scope is block-level numbering, not independent numbering of every row of an align environment.
- Keep `\label` targets and `\ref` / `\eqref` consumers document-scoped, case-sensitive, and independent of viewport/render order. Show missing/duplicate label diagnostics. References navigate to the current source target.
- Reuse the Markdown structure parser and Lezer fragments in a per-view worker. Coalesce edits after a short typing pause, defer during composition, and discard stale worker results by document revision. No whole-document parse or serialization in the synchronous edit handler.
- Cache rendered formula markup with bounded memory. Refresh only changed mathematical output; ordinary prose edits must not typeset unchanged formulas.
- Keep standalone HTML/native export mathematics consistent with editing; Word remains out of scope.

Known compatibility boundary: MathJax implements mathematical TeX extensions rather than arbitrary LaTeX packages. Macro definitions are initially expression-scoped. Cross-document references and bibliography management are deferred.
