import { convertFileSrc } from "@tauri-apps/api/core"
import { isWindowsPath } from "./workspace"

let loadCounter = 0
/** One cache identity per document state; edits and hover previews reuse it. */
export function nextImageLoadRevision(): string {
  return `${Date.now().toString(36)}-${(++loadCounter).toString(36)}`
}

export function makeImageResolver(
  getDocPath: () => string | null,
  convert: (path: string) => string = convertFileSrc,
  revision?: string,
) {
  return (src: string) => {
    if (/^(https?:|data:|blob:)/i.test(src)) return src
    if (/^asset:/i.test(src)) return withImageRevision(src, revision)
    const docPath = getDocPath()
    if (!docPath) return src
    // Backslash is a separator only in Windows document paths; on POSIX it is
    // a literal file-name character and rewriting it would pick the wrong dir.
    const normalizedPath = isWindowsPath(docPath) ? docPath.replace(/\\/g, "/") : docPath
    const dir = normalizedPath.slice(0, normalizedPath.lastIndexOf("/") + 1)
    return withImageRevision(convert(dir + src), revision)
  }
}

/** A query changes WebView cache identity while the native asset path stays identical. */
function withImageRevision(url: string, revision: string | undefined): string {
  if (!revision) return url
  const hashAt = url.indexOf("#")
  const base = hashAt < 0 ? url : url.slice(0, hashAt)
  const hash = hashAt < 0 ? "" : url.slice(hashAt)
  return `${base}${base.includes("?") ? "&" : "?"}omd_image_revision=${encodeURIComponent(revision)}${hash}`
}
