"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import LanguageSwitch from "./language-switch";
import { localPath, sectionKeys, words } from "../lib/locale";

export default function Nav({ language }) {
  const t = words[language];
  const pathname = usePathname() || "/";
  const [open, setOpen] = useState(false);

  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (event) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const linkFor = (section) => localPath(language, section);
  const isActive = (href) => pathname === href;

  return (
    <header className="site-header">
      <div className="container nav">
        <Link href={localPath(language)} className="brand" aria-label={t.siteTitle}>
          <span className="brand-mark" aria-hidden="true">W</span>
          <span>WARUNA <strong>SCIENCE</strong><small>ACADEMY</small></span>
        </Link>

        <nav className="nav-main" aria-label={language === "si" ? "ප්‍රධාන මෙනුව" : "Main navigation"}>
          <Link href={localPath(language)} aria-current={isActive(localPath(language)) ? "page" : undefined}>{t.home}</Link>
          {sectionKeys.map((section) => (
            <Link key={section} href={linkFor(section)} aria-current={isActive(linkFor(section)) ? "page" : undefined}>{t[section]}</Link>
          ))}
        </nav>

        <div className="nav-actions">
          <LanguageSwitch language={language} />
          <Link href="/register" className="btn btn-gold btn-sm">{language === "si" ? "ලියාපදිංචිය" : "Register"}</Link>
          <button type="button" className="nav-toggle" aria-expanded={open} aria-label={open ? "Close menu" : "Open menu"} aria-controls="mobile-nav" onClick={() => setOpen(!open)}>
            <span />
          </button>
        </div>

        <div className="mobile-nav" id="mobile-nav" aria-hidden={!open}>
          <Link href={localPath(language)}>{t.home}</Link>
          {sectionKeys.map((section) => <Link key={section} href={linkFor(section)}>{t[section]}</Link>)}
          <Link href="/register" className="btn btn-gold">{language === "si" ? "ලියාපදිංචිය" : "Register for classes"}</Link>
        </div>
      </div>
    </header>
  );
}
