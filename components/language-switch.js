"use client";
import { usePathname } from "next/navigation";

export default function LanguageSwitch({ language }) {
  const pathname = usePathname() || "/";
  if (/^\/(register|admin)(?:\/|$)/.test(pathname)) return null;
  const target = language === "en" ? (pathname === "/" ? "/si" : "/si" + pathname)
    : (pathname.replace(/^\/si(?=\/|$)/, "") || "/");
  return (
    <a className="language" href={target} hrefLang={language === "en" ? "si" : "en"} onClick={event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      if (!location.search && !location.hash) return;
      event.preventDefault();
      location.assign(target + location.search + location.hash);
    }}>{language === "en" ? "සිංහල" : "English"}</a>
  );
}
