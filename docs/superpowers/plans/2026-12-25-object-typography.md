# Table and caption typography implementation

1. Add independently sanitized tableText/tableCaption/figureCaption preferences,
   preserving inherited defaults and existing caption gap keys.
2. Reuse typography fields with unique ids and accessible groups in Tables and
   Images; retain separate outside element gaps and reset behavior.
3. Apply scoped local font aliases, point-based styles and cancellable natural
   measurements to rendered and edited cells and both caption projections.
4. Extend native Word styles and cell alignment precedence using the same values.
5. Test persistence, boundaries, independent groups, table editing, column
   precedence, long/math captions, async metrics and OOXML. Run full verification,
   package, quit normally and replace/register/launch the Applications copy.
