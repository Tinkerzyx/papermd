import { useEffect, useState } from "react"
import { ChevronRight, ExternalLink } from "lucide-react"
import appIcon from "./assets/app-icon.png"
import { PROJECT_URL, REPO_SLUG } from "./constants"
import { currentPlatform } from "./platform"
import { useT } from "./i18n"
import license from "../../../LICENSE?raw"
import notice from "../../../NOTICE?raw"
import thirdParty from "../../../THIRD_PARTY_NOTICES.md?raw"

interface AboutProps {
  getAppVersion?: () => Promise<string>
  getAppBuildDate?: () => Promise<string>
  openUrl?: (url: string) => void
}

function useBuildInfo(read?: () => Promise<string>) {
  const [value, setValue] = useState<string | null>(null)
  useEffect(() => {
    let active = true
    setValue(null)
    void read?.().then(
      result => { if (active) setValue(result) },
      () => { if (active) setValue(null) },
    )
    return () => { active = false }
  }, [read])
  return value
}

export function AboutContent({ getAppVersion, getAppBuildDate, openUrl }: AboutProps) {
  const t = useT()
  const version = useBuildInfo(getAppVersion)
  const buildDate = useBuildInfo(getAppBuildDate)
  return (
    <section className="paper-about">
      <header className="paper-about-header">
        <img className="about-icon" src={appIcon} alt="" width={64} height={64} />
        <div>
          <h3>PaperMd</h3>
          <div className="paper-about-meta">
            {version && <span>{t("about.version", { version })}</span>}
            <span>{t(`about.platform.${currentPlatform()}`)}</span>
            {buildDate && <span>{t("about.buildDate", { date: buildDate })}</span>}
          </div>
        </div>
      </header>
      <section>
        <h4>{t("about.development")}</h4>
        <p>{t("about.credit")}</p>
        <p>{t("about.changes")}</p>
        <p>{t("about.origin")}</p>
        <button type="button" className="about-link" onClick={() => openUrl?.(PROJECT_URL)}>
          github.com/{REPO_SLUG}<ExternalLink aria-hidden="true" size={12} />
        </button>
      </section>
      <section>
        <h4>{t("about.licenses")}</h4>
        <p>Copyright 2026 oh-my-md contributors</p>
        <p className="paper-about-terms">{t("about.terms")}</p>
        <div className="paper-about-notices">
          <Notice title={t("about.apache")} text={license} />
          <Notice title={t("about.notice")} text={notice} />
          <Notice title={t("about.thirdParty")} text={thirdParty} />
          <Notice title={t("about.dependencies")} />
        </div>
      </section>
    </section>
  )
}

function Notice({ title, text }: { title: string; text?: string }) {
  const t = useT()
  const [expanded, setExpanded] = useState(false)
  const [content, setContent] = useState(text)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!expanded || content) return
    // The large dependency inventory should cost nothing on editor startup.
    let active = true
    setFailed(false)
    void import("../DEPENDENCY_LICENSES.txt?raw").then(
      module => { if (active) setContent(module.default) },
      () => { if (active) setFailed(true) },
    )
    return () => { active = false }
  }, [expanded, content])
  return (
    <details onToggle={event => setExpanded(event.currentTarget.open)}>
      <summary><ChevronRight size={14} aria-hidden="true" />{title}</summary>
      {expanded && <pre tabIndex={0} aria-label={title} role="region">
        {content ?? (failed ? t("about.unavailable") : t("about.loading"))}
      </pre>}
    </details>
  )
}
