import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { SettingsModal } from '../src/SettingsModal'
import { DEFAULT_SETTINGS } from '../src/settings'
import { initLocale } from '../src/i18n'

afterEach(cleanup)

it('separates writing assistance from typography and groups all elements without losing formula spacing', () => {
  initLocale('en')
  const save = vi.fn()
  render(<SettingsModal isOpen settings={DEFAULT_SETTINGS} onSave={save} onClose={() => {}} />)
  fireEvent.click(screen.getByRole('tab', { name: 'Editor' }))
  expect(screen.getByLabelText('Spellcheck')).toBeTruthy()
  expect(screen.queryByLabelText('Font Size')).toBeNull()
  fireEvent.click(screen.getByRole('tab', { name: 'Typography' }))
  const tabs = within(screen.getByRole('tablist', { name: 'Typography elements' }))
  expect(tabs.getAllByRole('tab').map(tab => tab.textContent)).toEqual(['General', 'Body', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'Tables', 'Images', 'Formulas'])
  expect(screen.getByLabelText('Font Size')).toBeTruthy()
  expect(screen.queryByRole('spinbutton', { name: 'Standalone formulas: space before (pt)' })).toBeNull()
  fireEvent.click(tabs.getByRole('tab', { name: 'General' }))
  expect(screen.getByRole('switch', { name: 'Document line grid' })).toBeTruthy()
  expect(screen.queryByLabelText('Font Size')).toBeNull()
  fireEvent.click(tabs.getByRole('tab', { name: 'Formulas' }))
  expect(screen.queryByRole('switch', { name: 'Document line grid' })).toBeNull()
  expect(screen.getByRole('spinbutton', { name: 'Standalone formulas: space before (pt)' })).toBeTruthy()
  for (let level = 1; level <= 6; level++) {
    fireEvent.click(tabs.getByRole('tab', { name: `H${level}` }))
    expect(screen.getByLabelText('Font Size')).toBeTruthy()
    expect(screen.getByLabelText('Alignment')).toBeTruthy()
    expect(screen.getByRole('radiogroup', { name: 'First-line Indent' })).toBeTruthy()
    fireEvent.change(screen.getByRole('spinbutton', { name: `Heading ${level}: space before (pt)` }), { target: { value: '9' } })
    expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ elementSpacingPt: expect.objectContaining({ [`h${level}`]: { before: 9, after: null } }) }))
  }
  fireEvent.click(tabs.getByRole('tab', { name: 'Tables' }))
  expect(screen.getByRole('group', { name: 'Table contents' })).toBeTruthy()
  expect(screen.getByRole('group', { name: 'Table captions' })).toBeTruthy()
  expect(screen.getByRole('spinbutton', { name: 'Table captions: space after (pt)' })).toBeTruthy()
  fireEvent.keyDown(tabs.getByRole('tab', { name: 'Tables' }), { key: 'ArrowRight' })
  expect(tabs.getByRole('tab', { name: 'Images' }).getAttribute('aria-selected')).toBe('true')
  expect(document.activeElement).toBe(tabs.getByRole('tab', { name: 'Images' }))
  expect(screen.getByRole('spinbutton', { name: 'Figure captions: space after (pt)' })).toBeTruthy()
  expect(screen.getByRole('tab', { name: 'Typography' }).getAttribute('aria-selected')).toBe('true')
})
