# Body typography

Approved scope: rename the editor typography group to Body Typography, expose independent Chinese and Western font pickers, and offer first-line indentation of none, two or four character widths.

- Persist `chineseFontFamily`, `westernFontFamily` and `paragraphIndent`. Older settings inherit the existing `fontFamily` for both scripts and default to no paragraph indentation. Keep `tabSize` as the existing tab-display setting rather than repurposing its stored meaning.
- Apply fonts and indentation to normal top-level body paragraphs in Live Preview. Rendered table headers, cells and active cell projections use the same Chinese/Western font stack without paragraph indentation. Source table grids and inline code retain monospace fonts. Headings, lists, code and display math keep their existing layout. Each manually separated body line receives first-line indentation, even within one Markdown paragraph; automatic wrapping never repeats it. Lines consisting only of inline mathematics receive no indentation.
- Use a local font-face alias restricted to CJK Unicode ranges, followed by the Western font stack. This prevents a bilingual Chinese font from taking over Latin glyphs. Font files are installed in the user's macOS Fonts directory, not embedded in the app.
- Classify visible lines using the existing Markdown tree in a ViewPlugin. No block decorations, forced parsing, whole-document styling pass or source whitespace insertion.
- All choices are display preferences; Markdown bytes remain unchanged. Word export remains deferred.
