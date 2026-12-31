# Engine Domain

> **Parent:** [`../../AGENTS.md`](../../AGENTS.md)
> **Scope:** Markdown parsing, CodeMirror live-preview state, decorations, block widgets, HTML export, and engine tests (`packages/engine/**`). Framework-independent (no React/Tauri), browser-DOM-aware.

## Subdomain Guides (Proximity Scoped)

Read the applicable subdomain guides for source changes and the tests exercising them; `test/**` does not inherit guides under `src/**`. Table work spans parsing, formatting, and widgets: read the tables guide as well as each file's ancestor guides.

| Subdirectory | Guide | Covers |
| --- | --- | --- |
| `src/decorations/**` | [`src/decorations/AGENTS.md`](./src/decorations/AGENTS.md) | `StateField` progressive/windowed build, `atomicRanges`, Route A folding, `BlockWidget` 5 contracts |
| `src/format/**` | [`src/format/AGENTS.md`](./src/format/AGENTS.md) | `Prec.highest` Enter/Tab/Backspace chain, `blockPrefixOf`, `autoPair`, shortcut derivation |
| `src/tables/**` | [`src/tables/AGENTS.md`](./src/tables/AGENTS.md) | Three-state table model (rendered / in-cell / source), Lezer-range edits, hover/source toolbars, `parseCell` |
| `src/parse/**` | [`src/parse/AGENTS.md`](./src/parse/AGENTS.md) | Lezer extensions, `chars.ts`, `isEscaped`/`skipInlineCode`, `inVerbatim`, no full-tree parses |

## Local Structure

```text
packages/engine/
├── src/
│   ├── index.ts                 # Public barrel: editorExtensions, collectOutline, exportHtml, shortcuts, nav/table APIs
│   ├── documentIndex/           # Worker-safe whole-doc incremental index (headings, refs, anchors, footnotes, stats)
│   ├── outline.ts · stats.ts    # Read-only heading outline and word/character counts (rope-aware)
│   ├── docText.ts               # Streamed-chunk → CM Text assembly (LARGE-tier open ingest)
│   ├── safeModeRendering.ts · performancePolicy.ts · performancePolicyDiagnostics.ts
│   ├── links.ts · footnotesNav.ts · fenceInfo.ts
│   ├── lists/ordered.ts         # Ordered-list display labels and reversible normalization StateField
│   ├── modes/livePreview.ts     # Live/source compartment, Mod-e keymap, toggleShortcutLabels
│   ├── navigation/              # caretClamp.ts (lineContentStart clamp) + blockEntry.ts (ArrowUp/Down into blocks)
│   ├── parse/                   # Lezer Markdown + dialect extensions + complexTable.ts (see src/parse/AGENTS.md)
│   ├── semantic/                # linkParts, imageParts, escapeParts, hardBreakParts, referenceIndexExtension
│   ├── decorations/             # StateField live preview + widgets (see src/decorations/AGENTS.md)
│   │   ├── specIndex.ts         # O(n) spec algebra: fast change mapping, partition, dedup, merge
│   │   └── ranges.ts            # Closed-interval algebra: merge/subtract/intersect/specKept
│   ├── format/                  # Editing commands + keymaps (see src/format/AGENTS.md)
│   ├── tables/                  # Lezer-range table model + edits (see src/tables/AGENTS.md)
│   ├── paste/                   # Semantic clipboard importer (prepareSmartPaste, planSmartPaste, serializeComplexTable, blockBoundaries)
│   ├── export/                  # html.ts (document walkers + document assembly), tableHtml.ts, primitives.ts (escaping + link/image emitters), sanitize.ts (export URL gate), richRenderers.ts, katexAssets.ts, readyScript.ts, styles.ts, printSetup.ts, printContract.json, printRules.css, shikiExport.ts, mathHtmlCache.ts
│   ├── mermaid/                 # renderer.ts (serialized queue + cache), palette.ts (WCAG light/dark base theme + opaque .labelBkg themeCSS), svgSize.ts (intrinsic viewBox normalization)
│   ├── shiki/ · highlight/      # Lazy single-flight Shiki highlighter + code syntax highlighting
│   └── cache/boundedLru.ts      # Bounded LRU cache
└── test/                        # Vitest suite + fixtures/
```

## Public Surface & Domain Rules

1. **Expose host APIs only through `src/index.ts` (and `@omd/engine/document-index` for Workers):** Desktop code must consume `editorExtensions(options)` and exported pure helpers (`collectOutline`, `createDocumentIndexEngine`, `exportHtml`, `exportRichHtml`, `DEFAULT_PRINT_SETUP`, `renderPrintCss`, `sanitizePrintSetup`, `prepareSmartPaste`, `planSmartPaste`, `preparePlainTextFallback`, `normalizeBlockPaste`, semantic accessors/reference contexts, link/footnote nav, table range edits, ordered-list normalization commands) — never reach into internal engine submodules or re-parse Markdown. Worker entry points import from `@omd/engine/document-index` so `@codemirror/view` and nested code-language grammars stay out of the worker bundle.
2. **Pure command helpers:** Table edit helpers return range changes and formatting specs return `TransactionSpec | null`. Ordered-list accept/reject helpers return discriminated results: check `kind` before consuming `.transaction`; `stale` has no transaction. These helpers never dispatch.
3. **Host-injected capabilities:** Resolve image URLs via `EngineOptions.resolveImageSrc` and localized fallback strings via `EngineOptions.imageBrokenLabel` and `EngineOptions.mermaidLabels` (never import desktop i18n or Tauri APIs).
4. **No stock completion/pairing:** Only the `:`-only `emojiCompletion` and `format/autoPair.ts` are permitted; never enable stock `closeBrackets`, `indentOnInput`, or generic `autocompletion`.
5. **Module boundaries:** Apply the root size policy. Keep parsing in `parse/`, projection in `decorations/`, and editing plans in `format/`/`tables/`; put new responsibilities in cohesive modules rather than growing the widget or block dispatchers.
6. **One export URL gate (`export/primitives.ts`, `export/sanitize.ts`):** Every export path — top-level `Link`/`Autolink`/`Image`, GFM cells, and Complex Tables — writes `href`/`src` only through `anchorHtml`/`imageHtml`, which delegate to `sanitize.ts` and then `paste/urlPolicy.ts::normalizePasteUrl`. Never emit a link or image tag by hand: a renderer that formats `href` itself re-opens the table-cell scheme bypass. Rich image sources are validated before the host resolver runs.

## Heading Attributes

- `semantic/heading.ts::headingAttributes` owns completed trailing ID, class and key/value metadata. Preview, outline text, HTML and Word share its range. Source mode retains the exact suffix. Chapter counters read metadata independently of visible title text, including `number` and `.unnumbered`. Preserve literal braces, escapes, code and incomplete attributes. Cover `test/headingAttributes.test.ts` and desktop `e2e/outline-hover.spec.ts`.

## Body Typography

- `src/compact/` owns Live-only structural gap folding, active input rows, source-backed caret normalization and standard paragraph edit plans. Desktop opts in through `EngineOptions.compactMode` / `setCompactMode`; the engine default stays opt-in for embedders. Reuse parsed Markdown ownership and preserve literal regions, clipboard bytes and Source mode. Tests: `test/compactMode.test.ts`, desktop `e2e/compact-mode.spec.ts`, and compact scenarios in `bench/perfGate.test.ts`.

- `decorations/bodyTypography.ts` provides viewport-only line decorations for normal body paragraphs. Reuse the current syntax tree; never force parsing, add block decorations to the ViewPlugin, or add typography specs to the document-wide live-preview index.
- Standalone inline-math lines and display formulas must not receive paragraph indentation. Rendering preferences must not modify source whitespace; `test/bodyTypography.test.ts` and the desktop browser test cover this contract.
- `decorations/elementSpacing.ts` projects geometry-bearing body/image/formula/caption classes through the progressive StateField when `EngineOptions.renderElementSpacing` is enabled. Font/indent remain viewport projections; heading boundaries reuse their existing line decorations. Reuse `semantic/bodyLine.ts` and table/figure semantic readers instead of parsing captions in the host. Cover source preservation and incremental equivalence in `test/elementSpacing.test.ts`.
- `navigation/layoutScroll.ts` retains a distant explicit navigation intent while its parse/window and height measurements settle. Cancel on source/selection changes, manual wheel/touch/pointer input and view destruction. Keep this transient per-view state bounded; never force a full parse to stabilize a jump.

## Paper Mathematics

- `src/math/` owns MathJax rendering, document-scoped equation labels/numbers, and reference navigation. `parse/equationRef.ts` owns bare TeX references and `[-@eq:label]` citation syntax; table and export consumers share these semantics.
- The per-view equation worker reuses Lezer fragments and receives coalesced changes. Keep full-document parsing/serialization off synchronous transactions; guard replies by revision and delay requests during composition. `test/equationWorker.test.ts` covers these contracts.
- Numbering is currently per display block. Explicit tags override the display number; unnumbered/starred blocks opt out. Do not silently claim per-row AMS numbering or cross-document references.
- MathJax SVG glyph resources must resolve through the explicit local imports in `math/fontLoader.ts`; never rely on a CDN or dynamic package-name imports in the packaged app.
- Preview and rich export use the same MathJax renderer. Keep raw TeX in the document and expose failed rendering and unresolved/duplicate references.

## Export page layout

- `export/printSetup.ts` owns paper dimensions and heading breaks. Word passes
  portrait dimensions plus the orientation to docx. Use the oriented box for
  content widths. Verify `test/wordExport.test.ts`.
- Rich exports with `typographyCss` use `export/paragraphHtml.ts` to project
  manual prose lines without splitting inline nodes. Keep the synchronous
  clipboard path independent. Verify `test/export-typography.test.ts`.
- `export/pagedHtml.ts` measures escaped rich HTML in a temporary script-free,
  network-blocked frame. `splitPageBlock.ts` splits text, lists and tables.
  Static sheets own margins including running headers and footers. Continuous
  HTML omits paper rules. Both standalone modes forbid scripts. Verify in
  desktop `e2e/export-settings.spec.ts` with real layout.

## Word Export

- `export/word/lineGrid.ts` emits explicit paragraph-level `w:snapToGrid` through
  the public docx XML component API. Section line grids use point-to-twip pitch;
  only opted-in body/headings snap, while exact spacing and other objects opt
  out. Preserve the native auto/minimum/exact rules instead of flattening preview
  geometry into fixed spacing. Cover `test/wordLineGrid.test.ts`.

- **Word table rules (`export/word/write.ts`):** Export black 1 pt outer top/bottom rules, a 0.5 pt first-row bottom rule when body rows exist, no other borders and no shading. Border sizes use eighths of a point; preserve table typography, spans, repeated headers and reference fields. See `wordRangeAndThreeLineTable.test.ts`.

- `export/word/prepare.ts` snapshots the existing export tree and object indexes. `write.ts` owns native OOXML, editable OMML and additive paragraph/table edges; `client.ts` packages it in a disposable Worker. Keep unsupported formulas and unresolved references explicit errors rather than replacing them with images or text.
- Word references retain stable legal bookmarks, independent chapter SEQ counters and native REF instructions. Export numbering ignores manual TeX tags and preserves explicit unnumbered formulas. Cover package structures and source preservation in `test/wordExport.test.ts`, and the desktop export flow in `e2e/word-export.spec.ts`.
- Optional `WordTypography.headings` carries independently resolved H1–H6 fonts, canonical point sizes, alignment, native line rules and character indents. Apply them to heading styles and chapter numbering without changing outline levels or additive paragraph gaps. `test/wordHeadingTypography.test.ts` checks the generated OOXML; legacy engine callers may omit these overrides.
- Optional `WordTypography.objects` supplies independent TableText, TableCaption and FigureCaption styles. Cell paragraph gaps are inside existing cell margins, while caption edges still use the additive block spacing calculation. `documentAlignment` preserves authored column alignment; explicit overrides come from TableText. Keep header repetition, OMML and native caption/REF fields intact. Verify `test/wordObjectTypography.test.ts` and desktop `e2e/object-typography.spec.ts`.
- Pure equation/figure/table citation readers live in `semantic/objectReferences.ts`. Worker code must not import their Markdown extension or UI owners; doing so creates a parser initialization cycle.

## Ordered-List Normalization Invariants (`lists/ordered.ts`)

1. Mount `orderedNormalizationState` directly in `editorExtensions()`, never inside `livePreviewCompartment`, so pending notices and post-reject suppression survive Source/Live toggles.
2. Classify batches via `normalizationTrigger(hasUserDocChange, treeLength, docLength)`: passes while `treeLength < docLength` merge into one `preview-entry` notice (keeping first `original` and latest `normalized`); complete-tree passes after a user edit are `user-followup` and only refresh already-pending markers.
3. `rejectOrderedListNormalization` restores unedited markers, suppresses further rewrites for that `EditorState` session, and keeps consecutive preview numbers via `widget:ordered-mark`. Compare notices by `.id`, not object reference.

## Semantic Projection & Smart Paste Invariants

1. **One semantic reader per syntax family (`src/semantic/`, `parse/cell.ts`):** `linkParts`, `imageParts`, `escapeParts`/`hardBreakParts`, `headingPlainText` (via `visibleInlineText`), and `parseCell` are the sole owners of Link/Autolink, Image, Escape/HardBreak, heading plain text (outline, anchor lookup, export heading IDs), and table-cell inline semantics. `referenceIndexExtension` is mounted at top level in `editorExtensions()` (incremental over changed/newly covered blocks; never scans the full document or calls `ensureSyntaxTree`). `widgets/tableCell.ts` is the sole preview cell DOM projection; reference-dependent widgets (`Image`, `Table`) invalidate on `resolveReference` identity in `build.ts::semanticProjections` and `TableWidget.eq`.
2. **One-parse validated Smart Paste (`src/paste/`):** `normalizeHtml.ts` (iterative DOM walk bounded by `MAX_PASTE_DOM_DEPTH`/`MAX_PASTE_DOM_NODES`), `urlPolicy.ts::normalizePasteUrl`, `triggerPolicy.ts::escapePasteText`, `serialize.ts`, `validate.ts::validatePasteCandidate`, and `smartPaste.ts::planSmartPaste` each have a single owner. Candidate validation performs at most one synthetic parse on `prefix + candidate + suffix` from the already-covered syntax tree; rejected or over-limit candidates degrade directly to whole-fragment strict literal.
3. **Closed Complex Table HTMLBlock (`parse/complexTable.ts`, `paste/serializeComplexTable.ts`, `decorations/widgets/complexTable.ts`):** Spanned/multi-block tables at top-level `Document`/`Paragraph` serialize to canonical CommonMark Type 6 `<table>...</table>` `HTMLBlock` (`boundary.end === "htmlBlock"`, no blank lines inside); inside lists/blockquotes they downgrade to GFM/plain text (`unsupportedTable`). `parseComplexTableBlock` is the closed-whitelist validator (2D occupancy grid, `normalizePasteUrl`, zero `innerHTML`) shared by `ComplexTableWidget` (`HTMLBlock` in `SELECTION_BLOCKS`) and `exportHtml`/`exportRichHtml`; non-conforming `HTMLBlock`s stay raw source in preview and escaped text in export.

## Testing

```sh
pnpm test:engine
pnpm test:desktop
pnpm --filter @omd/engine bench
pnpm --filter @omd/engine perf:gate   # blocking PERF-01/PERF-03 budget gate (own config, one worker)
```

- Use `test/helpers.ts::makeState` when a test requires a complete syntax tree (`ensureSyntaxTree`). Production code must **never** force full-document parsing (`apps/desktop/test/crossLayerNoFullTree.test.ts`).
- Use `drainPendingLiveBuild(view)` in tests that need all progressive decorations built synchronously.
- Every new widget type must have a real `EditorView` smoke test in `test/view.test.ts` asserting `EditorView.exceptionSink` stays empty.
- For decoration changes, compare incremental updates with a fresh rebuild and cover collapsed, partial, and fully covering selections. Async widgets need explicit completion/degradation assertions, not incidental microtask timing.
- Mock `mermaid` for happy-dom SVG success cases; keep the real library for invalid-syntax fallback tests.

## Addition Review

- `src/review/` owns full-document addition extraction, visible projection, acceptance planning, navigation and export projection. The existing versioned math worker publishes addition ranges alongside equation/table data. Commands must not scan or force-parse the whole document on the main thread.
- Acceptance removes delimiters in one isolated history transaction, validates source and read-only state, and deduplicates selected targets. Pending actions must revalidate both document identity and selection before execution. Cursor-inside resolves the innermost pair; out-of-range selections do nothing.
- In `review/commands.ts`, resolve an active table input selection back to document offsets. The outer caret can be parked at the table start. Count repeated navigation clicks while indexing and apply their combined movement only to the unchanged selection and document.
- Cover these contracts in `test/reviewAdditions.test.ts`, `test/reviewQueue.test.ts`, and desktop `e2e/review-additions.spec.ts`.

- `src/math/referencePreview.ts` owns per-view equation-reference hover bubbles. Resolve against the current versioned index, reuse the SVG renderer cache, and discard late renders after dismissal. Dismiss and remove transient body DOM/listeners on view destruction. Cover lifecycle behavior in `test/equationPreview.test.ts` and real layout in desktop `e2e/equation-preview.spec.ts`.

## Figure Index

- `src/figures/model.ts` owns standalone-image classification and figure labels. It uses the existing image semantics and shared chapter settings; figures and tables have independent counters. The background worker publishes both indexes together.
- `parse/standaloneImages.ts` splits completed top-level paragraphs around root Image elements on their own physical line, so figures need no blank separators. Reuse Lezer's inline ownership and `semantic/imageLine.ts` suffix validation; never split multiline code/emphasis, inline images or nested containers. The shared syntax output drives preview, indexing and exports. Cover `test/standaloneFigureLines.test.ts`, `test/standaloneFigureWord.test.ts` and desktop `e2e/standalone-figure-lines.spec.ts`.
- `src/figures/view.ts` decorates only visible attributes and rendered image wrappers. Preserve the stable image wrapper, source text, inline caption formatting and original media inspection lifecycle. `preview.ts` resolves images through the host facet and invalidates late results on dismissal.
- Cover labels, chapters, duplicate/missing targets, export and image references in `test/figureIndex.test.ts` and desktop `e2e/figure-index.spec.ts`.
