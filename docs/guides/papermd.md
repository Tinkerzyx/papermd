# PaperMd feature guide and acceptance checks

PaperMd is a desktop Markdown editor for academic writing. The independent
baseline is `papermd-baseline-0.1.10`. The native app reports version 0.1.11.
For a reproducible report also record `git rev-parse HEAD`. Implementation notes
are in [designs](../superpowers/specs), [plans](../superpowers/plans) and
[manual QA](../manual-qa.md). The [Windows handoff](./windows-x64-handoff.md)
tracks work still requiring native validation.

## A document for both machines

Copy the [sample directory](./sample) as a unit. Open `chapter.md` in PaperMd
with the PNG alongside it. Use a disposable copy for edits and exports. The
sample contains generated test prose and uses the application icon as a local
image. The engine test in `packages/engine/test/wordExport.test.ts` checks the
six indexed objects, their Word references and the two embedded drawings.

| Check | Expected result |
| --- | --- |
| First chapter | The equation, table and figure each start at 1.1. The table includes inline math and an equation reference. |
| Second chapter | All three counters restart at 2.1. The last figure reference points back to the first chapter. |
| Figures | A line containing a complete figure between two prose lines renders once. Its identifier stays editable in source. |
| Review | Two additions are dark red in Live. Navigate to each, accept, undo and check the source delimiters. |
| Formatting | The two percentage ranges remain ordinary text. Explicit subscript and superscript still work. |
| Word | Open the result in Word. Edit the fraction, update fields, inspect all three counters and verify the table borders. |

## Editing and navigation

- Switch between Source and Live from the side rail. Compact mode is on by
  default. In Live it hides blank separators, skips them during navigation and
  guards against repeated blank returns in prose. Source retains the separators.
- Use the outline and its hover panel to reach deep headings. Test a heading
  outside the visible range. Click a rendered cross-reference to navigate.
  Hover an equation reference to see a fitted formula and its number.
- Delimit additions with `{++` and `++}`. Source shows the marks. Live shows
  dark red text. Accepting an addition keeps its text. The innermost containing
  addition is used at the caret. A range can accept several additions. A
  selection outside all additions has no effect.
- Use Cmd or Ctrl with plus, minus or zero to change or reset interface zoom.
  Zoom persists independently of typesetting and export. Check reading position
  on a long document. Consult [keyboard shortcuts](./keyboard-shortcuts-en.md).
- Check file watching by updating an image without changing its name, changing
  the Markdown externally and choosing Reload. Verify the refreshed image.
  Use copies for save conflicts, undo, version history and recovery tests.

## Academic Markdown

- Inline math such as `$S_1^s$` works in prose and table cells. Display math
  uses `$$` delimiters. MathJax handles the supported TeX syntax. Give a formula
  a stable `\label{eq:mean}`, optionally use `\tag{1.1}`, and reference it
  using `[-@eq:mean]` or `\eqref{eq:mean}`. Check forward references and
  renumbering after edits. A full TeX distribution is not required.
- Attach `Table: Caption {#tbl:samples}` to a table. Use
  `![Caption](plot.png){#fig:signal}` on its own line for a figure.
  Reference them using `[@tbl:samples]` and `[@fig:signal]`. Use unique IDs.
  See the sample front matter for chapter depth, prefixes and templates.
- Check column alignment, cell edits and inline mathematics after switching
  modes. Keep authored Markdown unchanged when simply viewing or exporting.

## Typography and export

- Preferences → Typography separates the document grid, body, H1 through H6,
  tables, figures and display equations. Text styles support Chinese and
  Western fonts, point sizes, paragraph alignment, first-line indentation,
  before and after spacing and Word-style line spacing. Table cells and
  captions have independent text settings. Neighbouring margins add.
- Body and headings can independently snap to the document line grid. Keep
  font measurement, paragraph line spacing and grid pitch separate. A 15.6 pt
  pitch is a test case. Windows native font measurement remains an open task.
- Export preferences share page size, orientation, margins and page options
  across paged output. Check PDF, paged HTML and Word. Check continuous HTML
  and PNG without paper limits. Interface zoom should not change exports.
- Word output uses native editable OMML, separate chapter-based SEQ counters,
  bookmarks and REF fields. Numbering follows document order in Word, so a
  custom preview tag can differ. Figures remain images. Word tables use 1 pt
  outer horizontal rules and a 0.5 pt header separator. Additions retain
  color. Bibliographic text stays plain. Tracked revisions and reference
  manager integration are outside this baseline.

The app retains the upstream file tree, tabs, search and replace, keyboard
commands, diagrams, code highlighting, themes, local diagnostics and recovery.
Open Preferences → About for attribution, build metadata and offline licenses.
PaperMd uses `local.papermd.desktop` and has no upstream update channel.
