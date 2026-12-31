// Modified for PaperMd from oh-my-md (Apache-2.0). See NOTICE.
// Modified for PaperMd to show the same attribution in the menu and Settings.
import { useRef } from "react"
import { AboutContent } from "./AboutContent"
import { useT } from "./i18n"
import { Dialog } from "./Dialog"
import type { DesktopServices } from "./desktopServices"

export function AboutDialog(props: {
  isOpen: boolean
  services: DesktopServices
  onClose: () => void
}) {
  const t = useT()
  const closeButtonRef = useRef<HTMLButtonElement | null>(null)
  return (
    <Dialog
      isOpen={props.isOpen}
      onClose={props.onClose}
      ariaLabel={t("about.title")}
      className="about-dialog"
      initialFocusRef={closeButtonRef}
    >
      <div className="about-body">
        <AboutContent getAppVersion={props.services.appVersion} getAppBuildDate={props.services.appBuildDate}
          openUrl={url => { void props.services.openExternal?.(url) }} />
      </div>
      <div className="about-actions">
        <button type="button" className="about-close-btn" onClick={props.onClose} ref={closeButtonRef}>
          {t("about.close")}
        </button>
      </div>
    </Dialog>
  )
}
