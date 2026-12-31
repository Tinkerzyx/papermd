import { useEffect, useRef, useState } from 'react'

/** Keep incomplete decimal input local; only finite values cross the settings boundary. */
export function TypographyNumber({ value, label, id, min, max, onChange, unit = 'pt' }: {
  unit?: 'pt' | 'multiple'; value: number; label?: string; id?: string; min: number; max: number; onChange: (value: number) => void
}) {
  const [draft, setDraft] = useState(String(value))
  const focused = useRef(false)
  useEffect(() => { if (!focused.current) setDraft(String(value)) }, [value])
  return <input id={id} type="number" className={`settings-input settings-input-number${unit === 'pt' ? ' settings-input-pt' : ''}`}
    aria-label={label} min={min} max={max} step={0.25} value={draft}
    onFocus={() => { focused.current = true }}
    onChange={event => {
      setDraft(event.currentTarget.value)
      const number = event.currentTarget.valueAsNumber
      if (Number.isFinite(number)) onChange(number)
    }}
    onBlur={() => { focused.current = false; setDraft(String(value)) }}
    onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }} />
}
