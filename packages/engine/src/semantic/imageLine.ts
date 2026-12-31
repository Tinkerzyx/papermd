/** A figure's optional attribute suffix; image syntax stays owned by Lezer. */
export function figureLineSuffix(text: string): { label: string | null } | null {
  if (!text.trim()) return { label: null }
  const attributes = /^[ \t]*\{#([^\s{}]+)(?:[ \t]+[^{}]*)?\}[ \t]*$/.exec(text)
  return attributes ? { label: attributes[1] } : null
}
