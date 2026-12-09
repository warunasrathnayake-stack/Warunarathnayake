import Link from "next/link";
import LanguageSwitch from "./language-switch";
import { facebook } from "../lib/content";
import { localPath, sectionKeys, words } from "../lib/locale";
import "../app/globals.css";

export default function Shell({ language, children, bodyClassName }) {
  const t = words[language];
  return (
    <html lang={language}>
      <body className={bodyClassName}>
        <header className="site-header">
          <div className="container nav">
            <Link href={localPath(language)} className="brand" aria-label={t.siteTitle}>
              <span className="brand-mark" aria-hidden="true">W</span>
              <span>WARUNA <strong>SCIENCE ACADEMY</strong></span>
            </Link>
            <nav aria-label={language === "si" ? "ප්‍රධාන මෙනුව" : "Main navigation"}>
              <Link href={localPath(language)}>{t.home}</Link>
              {sectionKeys.map(section => <Link href={localPath(language, section)} key={section}>{t[section]}</Link>)}
            </nav>
            <div className="nav-actions">
              <LanguageSwitch language={language} />
              <Link href="/register" className="button button-small">{language === "si" ? "ලියාපදිංචිය" : "Register"}</Link>
            </div>
          </div>
        </header>
        <main>{children}</main>
        <footer className="site-footer">
          <div className="container footer-inner">
            <div><strong>{t.name}</strong><p>{t.footer}</p></div>
            <a href={facebook}>Facebook →</a>
          </div>
        </footer>
      </body>
    </html>
  );
}
