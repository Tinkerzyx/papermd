// Full-App e2e harness: mounts the real desktop <App> in a plain browser page
// with an in-memory DesktopServices double. No Tauri IPC, no happy-dom stand-in:
// a real Chromium user journey (open → edit → save, conflict diff, snapshot
// restore, media lightbox, ARIA invariants) runs against the shipped shell.
import type { PrintSetup } from "@omd/engine"
import { createRoot } from "react-dom/client"
import App from "../src/App"
import type { DesktopServices, SnapshotEntry } from "../src/desktopServices"
import type { TreeEntry } from "../src/fileTreeState"
import type { SearchHit } from "../src/SearchPanel"
import type { SavedSessionState } from "../src/sessionRestore"
import type { UpdateAdapter } from "../src/updateAdapter"
import { DEFAULT_SETTINGS, type UserSettings } from "../src/settings"
import { setLocale } from "../src/i18n"
import { makeFakeDisk } from "../test/fakeDisk"
import "../src/styles.css"

const WORKSPACE = "/notes"
const WELCOME_PATH = `${WORKSPACE}/welcome.md`
const ROADMAP_PATH = `${WORKSPACE}/roadmap.md`
const COPY_PATH = `${WORKSPACE}/copy.md`
const NOTE_NAMES = ["roadmap.md", "welcome.md"] as const

const WELCOME_DOC = [
  "# Welcome",
  "",
  "Paragraph in welcome note.",
  "",
  '![Sample diagram](data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAYAAACp8Z5+AAAAEklEQVR42mNk+M9QzwAEjDAGACCcAwb3t2wGAAAAAElFTkSuQmCC "Sample diagram")',
  "",
  "| Column | Value |",
  "| --- | --- |",
  "| Alpha | 1 |",
  "",
].join("\n")

const ROADMAP_DOC = "# Roadmap\n\nInitial roadmap plan.\n"
const SNAPSHOT_FILE = "1700000000001.md"
const SNAPSHOT_MTIME_MS = 1700000000001
const SNAPSHOT_BYTES = 2048
const SNAPSHOT_TEXT = "# Roadmap\n\nRestored snapshot milestone.\n"
// 60s keeps autosave out of the way; every spec saves explicitly.
const AUTOSAVE_MS = 60_000
// 0 disables the fallback disk poll; native events are not available here.
const WATCH_MS = 0
// 0 materializes synchronously so a save never reads a stale buffer.
const DOC_MATERIALIZE_MS = 0

interface SavedEntry {
  readonly path: string
  readonly contents: string
}

interface SeededSnapshot {
  readonly entry: SnapshotEntry
  readonly contents: string
}

type NativeExport = { html: string; format: "png" | "pdf"; width: number; scale: number; page: PrintSetup }

export interface AppTestHandle {
  readDisk(path: string): string | null
  setDiskExternal(path: string, contents: string): void
  savedHistory(): readonly SavedEntry[]
  runMenuCommand(id: string): void
  errors(): readonly string[]
  settings(): UserSettings
  nativeExport(): NativeExport | null
  htmlExport(): string | null
  wordExport(): { targetId: string; docxBase64: string } | null
}

declare global {
  interface Window {
    __omdAppTest: AppTestHandle
    __omdSetInterfaceZoom?: (percent: number) => Promise<void>
    __omdInitialSettings?: Partial<UserSettings>
  }
}

const params = new URLSearchParams(location.search)
setLocale("en")
// `?theme=dark` must seed the persisted setting, not just the document attribute:
// the shell resolves `theme: "system"` back to light, which would silently drop
// dark mode before the first paint.
const initialTheme: UserSettings["theme"] = params.get("theme") === "dark" ? "dark" : "light"
document.documentElement.dataset.theme = initialTheme

const disk = makeFakeDisk()
disk.seed(WELCOME_PATH, WELCOME_DOC)
disk.seed(ROADMAP_PATH, ROADMAP_DOC)
const savedHistory: SavedEntry[] = []
const errors: string[] = []
let latestNativeExport: NativeExport | null = null
let latestHtmlExport: string | null = null
let latestWordExport: { targetId: string; docxBase64: string } | null = null
const snapshotsByPath = new Map<string, SeededSnapshot[]>([
  [ROADMAP_PATH, [{
    entry: { fileName: SNAPSHOT_FILE, mtimeMs: SNAPSHOT_MTIME_MS, sizeBytes: SNAPSHOT_BYTES },
    contents: SNAPSHOT_TEXT,
  }]],
])
// Mutable in-memory host state: the app reads and writes it like the Tauri shard.
const memory: { session: SavedSessionState | null; settings: UserSettings } = {
  session: null,
  settings: { ...DEFAULT_SETTINGS, theme: initialTheme, ...(params.has("savedFonts")
    ? { chineseFontFamily: "'FangSong'", westernFontFamily: "'Times New Roman'",
      headingTypography: { ...DEFAULT_SETTINGS.headingTypography, h1: { ...DEFAULT_SETTINGS.headingTypography.h1,
        chineseFontFamily: "'FangSong'", westernFontFamily: "'Times New Roman'" } } } : {}) },
}
if (params.has("exportTypography")) {
  const base = memory.settings
  const heading = { ...base.headingTypography.h1, fontSizePt: 15 }
  memory.settings = {
    ...base, fontSizePt: 12, paragraphLineSpacing: { kind: "oneAndHalf" }, paragraphIndent: 2, paragraphAlignment: "justify",
    documentLineGrid: { ...base.documentLineGrid, enabled: true, pitchPt: 16, headings: { ...base.documentLineGrid.headings, h2: false } },
    headingTypography: {
      h1: { ...heading, paragraphAlignment: "center", paragraphLineSpacing: { kind: "single" } },
      h2: { ...heading, paragraphIndent: 2, paragraphLineSpacing: { kind: "oneAndHalf" } },
      h3: { ...heading, fontSizePt: 14, paragraphLineSpacing: { kind: "exact", pt: 20.25 } },
      h4: { ...heading, fontSizePt: 12, paragraphLineSpacing: { kind: "atLeast", pt: 23.5 } },
      h5: { ...heading, fontSizePt: 11, paragraphAlignment: "right", paragraphLineSpacing: { kind: "multiple", value: 1.25 } },
      h6: { ...heading, fontSizePt: 10, paragraphAlignment: "distribute", paragraphLineSpacing: { kind: "double" } },
    },
    objectTypography: { ...base.objectTypography,
      tableText: { ...base.objectTypography.tableText, fontSizePt: 10, paragraphLineSpacing: { kind: "double" }, beforePt: 3 },
      tableCaption: { ...base.objectTypography.tableCaption, fontSizePt: 11, paragraphAlignment: "right" },
      figureCaption: { ...base.objectTypography.figureCaption, fontSizePt: 9, paragraphLineSpacing: { kind: "exact", pt: 13 } } },
    elementSpacingPt: { ...base.elementSpacingPt, body: { before: 3, after: 6 }, h1: { before: 6, after: 9 },
      table: { before: 6, after: 3 }, tableCaption: { before: 3, after: 6 },
      formula: { before: 3, after: 6 }, image: { before: 3, after: 6 }, figureCaption: { before: 9, after: 3 } },
    exportPaper: "letter", exportOrientation: "landscape", exportMarginTopMm: 12.7, exportHeadingPageBreak: "h1",
    exportWidth: 1200, exportScale: 3, exportHeaderFooter: true, exportHtmlLayout: params.has("paged") ? "paged" : "continuous",
  }
}
// Effects register these once; the test handle drives them deterministically, so
// a menu item behaves the same on macOS and Linux (no accelerator guessing).
const listeners: { menu: ((id: string) => void) | null; workspace: ((paths: string[]) => void) | null } = {
  menu: null,
  workspace: null,
}
let snapshotSequence = 0

const noOpUpdateAdapter: UpdateAdapter = {
  check: async () => null,
  relaunch: async () => undefined,
}

function noteEntries(): TreeEntry[] {
  return NOTE_NAMES
    .map(name => ({ name, path: `${WORKSPACE}/${name}`, is_dir: false }))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
}

function searchNotes(root: string, query: string, caseSensitive = false): SearchHit[] {
  const hits: SearchHit[] = []
  if (!query) return hits
  const dir = root.replace(/\/+$/, "")
  const needle = caseSensitive ? query : query.toLowerCase()
  for (const name of NOTE_NAMES) {
    const path = `${dir}/${name}`
    const snapshot = disk.readDocument(path)
    if (snapshot.kind !== "existing") continue
    snapshot.contents.split("\n").forEach((text, index) => {
      const at = (caseSensitive ? text : text.toLowerCase()).indexOf(needle)
      if (at < 0) return
      hits.push({ path, line: index + 1, text, start: at, end: at + query.length })
    })
  }
  return hits
}

const services: DesktopServices = {
  setInterfaceZoom: window.__omdSetInterfaceZoom,
  getSessionState: async () => ({
    folder: WORKSPACE,
    openPaths: [WELCOME_PATH],
    activePath: WELCOME_PATH,
  }),
  saveSessionState: async state => { memory.session = state },
  // No `sidebarVisible` field exists: the shell reads its open/closed flag from
  // localStorage (default open), so DEFAULT_SETTINGS is the whole contract.
  listSystemFonts: async () => ["Arial", "FangSong", "FangSong_GB2312", "SimSun", "SimHei", "Microsoft YaHei", "DengXian", "Times New Roman"],
  getWordFontMetrics: location.search.includes('wordMetrics=1') ? async families => families.map(requestedFamily => ({
    kind: 'resolved', requestedFamily, family: requestedFamily, postScriptName: requestedFamily,
    singleLineEm: ['FangSong', 'FangSong_GB2312', 'SimSun', 'SimHei'].includes(requestedFamily) ? 1.3
      : requestedFamily === 'Microsoft YaHei' ? 2703 / 2048 * 1.3 : requestedFamily === 'DengXian' ? 2134 / 2048 * 1.3 : 1.14990234375,
    source: 'fontTables', cjkAdjusted: requestedFamily !== 'Times New Roman',
  })) : undefined,
  getSettings: async () => ({ ...memory.settings, ...window.__omdInitialSettings }),
  pickExportPath: async format => format === "html" || params.has("exportTypography") ? `/notes/welcome.${format}` : null,
  exportPreview: async (html, _path, format, scale, width, _id, page) => {
    latestNativeExport = { html, format, scale, width, page }
    return null
  },
  writeExportedHtml: async (_path, html) => { latestHtmlExport = html },
  pickDocxExportTarget: async () => ({ targetId: 'test-word-target', fileName: 'paper.docx' }),
  writeDocxExport: async (targetId, docxBase64) => { latestWordExport = { targetId, docxBase64 } },
  saveSettings: async next => {
    memory.settings = next
    return true
  },
  allowWorkspaceDir: async () => undefined,
  allowDocumentAssets: async () => undefined,
  watchPaths: async () => undefined,
  listDir: async path => (path === WORKSPACE ? noteEntries() : []),
  listMarkdownFiles: async () => ({
    paths: [...NOTE_NAMES].map(name => `${WORKSPACE}/${name}`),
    truncated: false,
  }),
  searchMarkdown: async (root, query, caseSensitive) => ({
    hits: searchNotes(root, query, caseSensitive),
    truncated: false,
  }),
  readDocument: async path => disk.readDocument(path),
  readDocumentVersion: async path => disk.readDocumentVersion(path),
  saveDocument: async (path, contents, expected) => {
    const result = disk.saveDocument(path, contents, expected)
    if (result.status === "saved") savedHistory.push({ path, contents })
    return result
  },
  snapshotDocument: async path => {
    const snapshot = disk.readDocument(path)
    if (snapshot.kind !== "existing") return
    const now = Date.now()
    const list = snapshotsByPath.get(path) ?? []
    list.push({
      entry: {
        fileName: `${now}-${snapshotSequence++}.md`,
        mtimeMs: now,
        sizeBytes: snapshot.contents.length,
      },
      contents: snapshot.contents,
    })
    snapshotsByPath.set(path, list)
  },
  listSnapshots: async path =>
    (snapshotsByPath.get(path) ?? []).map(snapshot => snapshot.entry),
  readSnapshot: async (path, fileName) => {
    const found = (snapshotsByPath.get(path) ?? [])
      .find(snapshot => snapshot.entry.fileName === fileName)
    if (!found) throw new Error(`no snapshot ${fileName} for ${path}`)
    return found.contents
  },
  clearSnapshots: async path => { snapshotsByPath.delete(path) },
  pickOpenPath: async () => null,
  pickSavePath: async () => COPY_PATH,
  confirmDiscard: () => true,
  confirmClose: () => true,
  confirmExternalChange: () => false,
  appVersion: async () => "0.1.5",
  appBuildDate: async () => "2026-11-24",
  openExternal: async () => undefined,
  listenMenu: handler => {
    listeners.menu = handler
    return () => { listeners.menu = null }
  },
  listenWorkspaceChange: handler => {
    listeners.workspace = handler
    return () => { listeners.workspace = null }
  },
  reportError: message => { errors.push(message) },
}

window.__omdAppTest = {
  readDisk: path => disk.disk(path).contents(),
  setDiskExternal: (path, contents) => { disk.disk(path).set(contents) },
  savedHistory: () => savedHistory,
  runMenuCommand: id => { listeners.menu?.(id) },
  errors: () => errors,
  settings: () => ({ ...memory.settings }),
  nativeExport: () => latestNativeExport,
  htmlExport: () => latestHtmlExport,
  wordExport: () => latestWordExport,
}

createRoot(document.getElementById("root")!).render(
  <App
    services={services}
    autosaveMs={AUTOSAVE_MS}
    watchMs={WATCH_MS}
    docMaterializeMs={DOC_MATERIALIZE_MS}
    updateAdapter={noOpUpdateAdapter}
  />,
)
