import { GapVertical } from "lucide-react"
import { useT } from "./i18n"

export function CompactModeButton({ checked, disabled, onChange }: {
  checked: boolean
  disabled: boolean
  onChange: (checked: boolean) => void
}) {
  const t = useT()
  return <button type="button" role="switch" className="editor-side-button editor-compact-button"
    aria-label={t("editor.compact")} aria-checked={checked} disabled={disabled}
    title={t("editor.compact.description")} onMouseDown={event => event.preventDefault()}
    onClick={() => onChange(!checked)}>
    <GapVertical size={16} aria-hidden="true" />
  </button>
}
