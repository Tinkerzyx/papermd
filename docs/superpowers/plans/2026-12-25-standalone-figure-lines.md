# Standalone figure line implementation

1. Reproduce the missing target and add parser/index/export regression cases.
2. Split completed top-level paragraphs around root standalone Image lines using
   the existing inline parser; share suffix validation with the figure model.
3. Check incremental parse equivalence, preview/source transitions, caption
   numbering and references, HTML and native Word exports without editing source.
4. Export a test document with local images to a temporary
   file; run complete verification and browser/WebKit regressions.
5. Build, normally quit, replace/register/launch the Applications app and preserve
   documents, settings and recovery data.
