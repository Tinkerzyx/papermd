import { Text } from "@codemirror/state"
import { createEquationProcessor } from "./processor"
const processor = createEquationProcessor()
self.onmessage = (event: MessageEvent<{ version: number; lines?: string[]; changes?: unknown }>) => {
  const { version, lines, changes } = event.data
  try {
    if (lines) processor.open(Text.of(lines))
    else if (changes) processor.change(changes)
    self.postMessage({ version, snapshot: processor.finish() })
  } catch (error) {
    self.postMessage({ version, error: error instanceof Error ? error.message : String(error) })
  }
}
