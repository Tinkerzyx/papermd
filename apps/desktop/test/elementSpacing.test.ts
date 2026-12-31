import { expect, it } from 'vitest'
import { sanitizeSettings } from '../src/settings'
import { applyElementSpacing, DEFAULT_ELEMENT_SPACING, ELEMENT_SPACING_KINDS, MAX_ELEMENT_SPACING_PT, resolveElementSpace, sanitizeElementSpacing } from '../src/elementSpacing'

it('adds independent default spacing overrides while preserving existing preferences', () => {
  const settings = sanitizeSettings({ fontSizePt: 18, paragraphIndent: 2 })
  expect(settings).toMatchObject({ fontSizePt: 18, paragraphIndent: 2, elementSpacingPt: {
    body: { before: null, after: null }, h1: { before: null, after: null },
    formula: { before: null, after: null }, table: { before: null, after: null },
    image: { before: null, after: null }, tableCaption: { before: null, after: null },
    figureCaption: { before: null, after: null },
  } })
})

it('migrates legacy defaults with the current font size and keeps explicit points stable', () => {
  const defaults = sanitizeElementSpacing(undefined)
  expect(resolveElementSpace(defaults, 'table', 16)).toEqual({ before: 12.8, after: 12.8 })
  expect(resolveElementSpace(defaults, 'table', 18)).toEqual({ before: 14.4, after: 14.4 })
  expect(resolveElementSpace(defaults, 'table', 28)).toEqual({ before: 22.4, after: 22.4 })
  expect(resolveElementSpace(defaults, 'formula', 18)).toEqual({ before: 3, after: 3 })
  expect(resolveElementSpace(defaults, 'figureCaption', 18)).toEqual({ before: 6, after: 0 })
  const explicit = sanitizeElementSpacing({ table: { before: 7.3 } })
  expect(resolveElementSpace(explicit, 'table', 18)).toEqual({ before: 7.3, after: 14.4 })
  expect(resolveElementSpace(explicit, 'table', 28)).toEqual({ before: 7.3, after: 22.4 })
})

it('validates every saved side independently without discarding valid siblings', () => {
  const result = sanitizeElementSpacing({ h1: { before: 7.34, after: -1 }, h2: { before: Infinity, after: 5 },
    h3: { before: '8', after: NaN }, formula: [], table: { before: 9999 }, figureCaption: { after: 12 } })
  expect(result.h1).toEqual({ before: 7.34, after: 0 })
  expect(result.h2).toEqual({ before: null, after: 5 })
  expect(result.h3).toEqual({ before: null, after: null })
  expect(result.formula).toEqual({ before: null, after: null })
  expect(result.table).toEqual({ before: MAX_ELEMENT_SPACING_PT, after: null })
  expect(result.figureCaption).toEqual({ before: null, after: 12 })
  for (const raw of [null, [], false, 'wrong']) expect(sanitizeElementSpacing(raw)).toEqual(DEFAULT_ELEMENT_SPACING)
})

it('does not share mutable pairs between sanitized settings or mutate saved input', () => {
  const input = { body: { before: 3, after: 5 } }
  const first = sanitizeElementSpacing(input)
  first.body.after = 8
  first.h1.before = 12
  expect(input.body.after).toBe(5)
  expect(sanitizeElementSpacing(input).body.after).toBe(5)
  expect(DEFAULT_ELEMENT_SPACING.h1.before).toBeNull()
})

it('restores CSS variables for all sides and preserves the old standalone inline formula default', () => {
  const explicit = sanitizeElementSpacing({ body: { before: 3, after: 5 }, formula: { before: 10, after: 12 } })
  applyElementSpacing(explicit, 18)
  const style = document.documentElement.style
  expect(style.getPropertyValue('--omd-space-body-before')).toBe('3pt')
  expect(style.getPropertyValue('--omd-space-inline-formula-after')).toBe('12pt')
  applyElementSpacing(DEFAULT_ELEMENT_SPACING, 18)
  expect(style.getPropertyValue('--omd-space-body-before')).toBe('0pt')
  expect(style.getPropertyValue('--omd-space-table-after')).toBe('14.4pt')
  expect(style.getPropertyValue('--omd-space-inline-formula-after')).toBe('0pt')
  for (const kind of ELEMENT_SPACING_KINDS) expect(resolveElementSpace(DEFAULT_ELEMENT_SPACING, kind, 18).before).toBeGreaterThanOrEqual(0)
})
