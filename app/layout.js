import Link from "next/link";
import { facebook, sections } from "../lib/content";
import "./globals.css";

export const metadata = {
  title: { default: "වරුණ රත්නායක | Waruna Science", template: "%s | Waruna Science" },
  description: "හය ශ්‍රේණියේ සිට එකොළොස් ශ්‍රේණිය දක්වා සිංහල මාධ්‍ය විද්‍යාව. මහනුවර සහ පිළිමතලාව.",
};

export default function Layout({ children }) {
  return (
    <html lang="si">
      <body>
        <header className="site-header">
          <div className="container nav">
            <Link href="/" className="brand" aria-label="Waruna Science Home">
              <span className="brand-mark" aria-hidden="true">W</span>
              <span>WARUNA <b>SCIENCE</b></span>
            </Link>
            <nav aria-label="Main navigation">
              {sections.map(({ path, name }) => <Link href={path} key={path}>{name}</Link>)}
            </nav>
            <Link href="/contact#enquiry" className="button button-small">පන්ති විමසීම්</Link>
          </div>
        </header>
        <main>{children}</main>
        <footer className="site-footer">
          <div className="container footer-inner">
            <div><strong>වරුණ රත්නායක</strong><p>සිංහල මාධ්‍ය විද්‍යාව · මහනුවර සහ පිළිමතලාව</p></div>
            <a href={facebook}>Facebook ↗</a>
          </div>
        </footer>
      </body>
    </html>
  );
}
