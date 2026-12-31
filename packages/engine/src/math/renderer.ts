import { createMathHtmlCache } from "../export/mathHtmlCache"
const cache = createMathHtmlCache()
let modulePromise: Promise<typeof import("./mathjax")> | undefined
let queue: Promise<unknown> = Promise.resolve()

export function cachedMathMarkup(tex: string, display: boolean): string | null {
  return cache.get(`${display}:${tex}`) ?? null
}

/** Lazy, serialized and bounded: never typeset uncached math during a CM transaction. */
export function renderMathMarkup(tex: string, display: boolean): Promise<string> {
  const key = `${display}:${tex}`
  const cached = cache.get(key)
  if (cached !== undefined) return Promise.resolve(cached)
  const task = queue.then(async () => {
    const warm = cache.get(key)
    if (warm !== undefined) return warm
    await new Promise<void>(resolve => setTimeout(resolve, 0))
    modulePromise ??= import("./mathjax").catch(error => { modulePromise = undefined; throw error })
    const html = await (await modulePromise).typeset(tex, display)
    cache.set(key, html)
    return html
  })
  queue = task.catch(() => undefined)
  return task
}
