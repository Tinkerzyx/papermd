# Range and table export fixes

1. Reproduce the reported sentence and add regressions that fail before changes.
2. Prevent numeric-range tildes from pairing across prose while preserving explicit
   subscript/superscript and shared semantics across preview/cells/export.
3. Emit three-line Word table borders and remove cell fills without changing
   table typography, formulas, captions, numbering or source text.
4. Validate parser/OOXML, real browser/WebKit flows and a complete document.
5. Run complete verification, build, quit normally and replace/register/launch
   the Applications copy while preserving documents, preferences and drafts.
