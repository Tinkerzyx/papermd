import { expect, test, type Page } from '@playwright/test'

interface UsedFont {
  familyName: string
  glyphCount: number
}

/** Detect installed faces independently from the application's CSS aliases. */
export async function checkBilingualFonts(page: Page, used: UsedFont[]) {
  const painted = used.filter(font => font.glyphCount > 0).map(font => font.familyName)
  expect(painted.length).toBeGreaterThan(0)
  for (const family of ['FangSong', 'Times New Roman']) {
    const installed = await page.evaluate(async name => {
      const face = new FontFace('PaperMdFontProbe', `local('${name}')`)
      try {
        await face.load()
        return true
      } catch (error) {
        if (error instanceof DOMException && error.name === 'NetworkError') return false
        throw error
      }
    }, family)
    if (installed) {
      expect(painted).toContain(family)
    } else {
      expect(painted).not.toContain(family)
      test.info().annotations.push({
        type: 'font fallback',
        description: `${family} is absent. Chromium used ${painted.join(', ')}.`,
      })
    }
  }
}
