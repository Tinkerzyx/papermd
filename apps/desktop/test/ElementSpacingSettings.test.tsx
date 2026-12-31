import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { ElementSpacingRow, ElementSpacingSettings } from '../src/ElementSpacingSettings'
import { DEFAULT_ELEMENT_SPACING, sanitizeElementSpacing, type ElementSpacing } from '../src/elementSpacing'
import { setLocale } from '../src/i18n'

afterEach(cleanup)

it('offers accessible independent controls for all twelve element types', () => {
  setLocale('en')
  render(<><ElementSpacingRow kind="body" spacing={DEFAULT_ELEMENT_SPACING} fontSizePt={18} onChange={() => {}} />
    <ElementSpacingSettings spacing={DEFAULT_ELEMENT_SPACING} fontSizePt={18} onChange={() => {}} /></>)
  expect(screen.getAllByRole('spinbutton')).toHaveLength(24)
  expect((screen.getByRole('spinbutton', { name: 'Tables: space before (pt)' }) as HTMLInputElement).value).toBe('14.4')
  expect((screen.getByRole('spinbutton', { name: 'Figure captions: space before (pt)' }) as HTMLInputElement).value).toBe('6')
})

it('keeps empty drafts local, validates on change, and restores defaults without unrelated settings', () => {
  setLocale('en')
  const save = vi.fn()
  function Harness() {
    const [spacing, setSpacing] = useState<ElementSpacing>(sanitizeElementSpacing({ h2: { before: 7, after: 9 } }))
    return <ElementSpacingSettings spacing={spacing} fontSizePt={18} onChange={next => { save(next); setSpacing(sanitizeElementSpacing(next)) }} />
  }
  render(<Harness />)
  const field = screen.getByRole('spinbutton', { name: 'Heading 2: space before (pt)' }) as HTMLInputElement
  fireEvent.focus(field)
  fireEvent.change(field, { target: { value: '' } })
  expect(save).not.toHaveBeenCalled()
  fireEvent.blur(field)
  expect(field.value).toBe('7')
  fireEvent.change(field, { target: { value: '12.5' } })
  expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ h2: { before: 12.5, after: 9 } }))
  fireEvent.click(screen.getByRole('button', { name: 'Restore all spacing defaults' }))
  expect(field.value).toBe('0')
  expect(save).toHaveBeenLastCalledWith(DEFAULT_ELEMENT_SPACING)
})
