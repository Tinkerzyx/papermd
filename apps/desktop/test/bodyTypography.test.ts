import { describe, expect, it } from "vitest"
import { sanitizeSettings } from "../src/settings"

describe("body typography settings", () => {
  it("keeps old font choices and defaults paragraph indentation to none", () => {
    const settings = sanitizeSettings({ fontFamily: "'Menlo'" })
    expect(settings).toMatchObject({ chineseFontFamily: "'Menlo'", westernFontFamily: "'Menlo'", paragraphIndent: 0 })
  })
  it("persists separate fonts and validates all three indentation options", () => {
    for (const paragraphIndent of [0, 2, 4] as const) {
      const input = { chineseFontFamily: "'FangSong'", westernFontFamily: "'Times New Roman'", paragraphIndent }
      expect(sanitizeSettings(input)).toMatchObject(input)
    }
    expect(sanitizeSettings(JSON.parse('{"paragraphIndent":3}')).paragraphIndent).toBe(0)
  })
})
