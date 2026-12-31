export type WordFontMetric =
  | { kind: 'resolved'; requestedFamily: string; family: string; postScriptName: string;
      singleLineEm: number; source: 'fontTables'; cjkAdjusted: boolean }
  | { kind: 'unavailable'; requestedFamily: string; reason: string }
export type ResolveWordFonts = (families: string[]) => Promise<WordFontMetric[]>

/** Reject malformed IPC data before it can influence CSS geometry. */
export function parseWordFontMetrics(raw: unknown, requested: string[]): WordFontMetric[] {
  if (!Array.isArray(raw) || raw.length !== requested.length) throw new Error('Invalid font metrics response')
  return raw.map((entry: unknown, index) => {
    if (!entry || typeof entry !== 'object') throw new Error('Invalid font metrics entry')
    const item = entry as Record<string, unknown>
    if (item.requestedFamily !== requested[index]) throw new Error('Font metrics identity mismatch')
    if (item.kind === 'unavailable' && typeof item.reason === 'string') {
      return { kind: 'unavailable', requestedFamily: requested[index], reason: item.reason }
    }
    if (item.kind !== 'resolved' || typeof item.family !== 'string' || typeof item.postScriptName !== 'string'
      || typeof item.singleLineEm !== 'number' || !Number.isFinite(item.singleLineEm)
      || item.singleLineEm < 0.5 || item.singleLineEm > 4 || typeof item.cjkAdjusted !== 'boolean'
      || item.source !== 'fontTables') throw new Error('Invalid font metrics values')
    return { kind: 'resolved', requestedFamily: requested[index], family: item.family, postScriptName: item.postScriptName,
      singleLineEm: item.singleLineEm, source: item.source, cjkAdjusted: item.cjkAdjusted }
  })
}
