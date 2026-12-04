import Nav from "./nav";
import { CornerFlourish, SideMotif } from "./decor";
import { facebook } from "../lib/content";
import { localPath, words } from "../lib/locale";
import "../app/globals.css";

const fontHref =
  "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Manrope:wght@600;700;800&family=Sora:wght@600;700;800&family=Noto+Sans+Sinhala:wght@400;500;700&display=swap";

export default function Shell({ language, children }) {
  const t = words[language];
  return (
    <html lang={language}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href={fontHref} rel="stylesheet" />
      </head>
      <body>
        <Nav language={language} />
        <main>{children}</main>
        <footer className="site-footer section">
          <SideMotif size={170} tone="#FFCD00" className="float-slower" style={{ top: "-46px", right: "4%", opacity: .5 }} />
          <div className="container footer-inner">
            <div>
              <strong>{t.name}</strong>
              <p>{t.footer}</p>
            </div>
            <a href={facebook} target="_blank" rel="noopener noreferrer">Facebook →</a>
          </div>
          <CornerFlourish size={120} tone="#D90416" className="float-slow" style={{ bottom: "-26px", left: "2%", opacity: .28 }} />
        </footer>
      </body>
    </html>
  );
}
