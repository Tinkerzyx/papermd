import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { SettingsModal } from '../src/SettingsModal'
import { DEFAULT_SETTINGS } from '../src/settings'
import { initLocale } from '../src/i18n'

afterEach(cleanup)
it('keeps two complete table forms independently labelled and cached across all object groups', async () => {
  initLocale('en')
  const fonts = vi.fn(async () => ['FangSong', 'Times New Roman'])
  let saved = DEFAULT_SETTINGS
  function Harness() {
    const [settings, setSettings] = useState(DEFAULT_SETTINGS)
    return <SettingsModal isOpen settings={settings} onSave={next => { saved = next; setSettings(next) }} onClose={() => {}} listSystemFonts={fonts} />
  }
  render(<Harness />)
  fireEvent.click(screen.getByRole('tab', { name: 'Typography' }))
  fireEvent.click(screen.getByRole('tab', { name: 'Tables' }))
  const contents = within(screen.getByRole('group', { name: 'Table contents' }))
  const caption = within(screen.getByRole('group', { name: 'Table captions' }))
  fireEvent.change(contents.getByLabelText('Font Size'), { target: { value: '15.5' } })
  fireEvent.change(caption.getByLabelText('Font Size'), { target: { value: '17.5' } })
  fireEvent.change(contents.getByLabelText('Alignment'), { target: { value: 'right' } })
  fireEvent.change(contents.getByRole('spinbutton', { name: 'Table contents: space before (pt)' }), { target: { value: '4' } })
  expect(saved.objectTypography.tableText).toMatchObject({ fontSizePt: 15.5, paragraphAlignment: 'right', beforePt: 4 })
  expect(saved.objectTypography.tableCaption.fontSizePt).toBe(17.5)
  fireEvent.click(contents.getByLabelText('Chinese Font'))
  fireEvent.click(await screen.findByRole('option', { name: 'FangSong' }))
  fireEvent.click(caption.getByLabelText('Western Font'))
  fireEvent.click(await screen.findByRole('option', { name: 'Times New Roman' }))
  expect(fonts).toHaveBeenCalledOnce()
  fireEvent.click(screen.getByRole('tab', { name: 'Images' }))
  const figure = within(screen.getByRole('group', { name: 'Figure captions' }))
  fireEvent.change(figure.getByLabelText('Font Size'), { target: { value: '19.5' } })
  fireEvent.change(figure.getByRole('spinbutton', { name: 'Figure captions: space after (pt)' }), { target: { value: '6' } })
  expect(saved.objectTypography.figureCaption.fontSizePt).toBe(19.5)
  expect(saved.elementSpacingPt.figureCaption.after).toBe(6)
  fireEvent.click(screen.getByRole('button', { name: 'Restore all spacing defaults' }))
  expect(saved.objectTypography.tableText.beforePt).toBe(0)
  expect(saved.objectTypography.tableText.fontSizePt).toBe(15.5)
  expect(saved.objectTypography.figureCaption.fontSizePt).toBe(19.5)
  expect(saved.elementSpacingPt).toEqual(DEFAULT_SETTINGS.elementSpacingPt)
})
