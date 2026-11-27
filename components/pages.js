import Link from "next/link";
import { notFound } from "next/navigation";
import SubscribeForm from "./subscribe-form";
import { email, facebook, grades, phone, venues } from "../lib/content";
import { localPath, sectionKeys, words } from "../lib/locale";

export function Home({ language }) {
  const t = words[language];
  const classes = localPath(language, "classes");
  return (
    <>
      <section className="hero">
        <div className="container hero-grid">
          <div className="hero-copy">
            <p className="eyebrow">{t.seminar}</p>
            <h1>{t.hero}</h1>
            <p className="hero-detail">{t.heroText}</p>
            <div className="event">
              <strong>{t.eventTitle}</strong>
              <time dateTime="2026-12-05">{t.eventDate}</time>
              <span>{t.eventVenue}</span>
            </div>
            <div className="actions">
              <Link className="button" href="/register">{language === "si" ? "ලියාපදිංචි වන්න" : "Register for classes"} <span aria-hidden="true">→</span></Link>
              <Link className="text-link" href={classes}>{t.explore} <span aria-hidden="true">→</span></Link>
            </div>
          </div>
          <figure className="hero-photo">
            <img src="/launch-flyer.webp" width="1450" height="816" alt={t.heroImage} fetchPriority="high" />
          </figure>
        </div>
      </section>
      <section className="content-section container">
        <div className="section-heading"><h2>{t.venues}</h2><Link className="text-link" href={classes}>{t.allClasses} →</Link></div>
        <div className="card-grid">
          {venues.map(venue => (
            <Link className="card venue" href={classes + "#" + venue.id} key={venue.id}>
              <h3>{venueLabel(venue, language)}</h3><span aria-hidden="true">→</span>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}

function venueLabel(venue, language) {
  return language === "si" ? venue.name + " – " + venue.town : venue.english;
}

function About({ t, language }) {
  return (
    <div className="about-grid">
      <div className="prose">
        <p className="small-label">{t.role}</p>
        <h2>{t.name}</h2>
        <p>{t.bio}</p>
        <p className="credential">{t.qualifier}</p>
        <Link className="button" href={localPath(language, "classes")}>{t.explore} →</Link>
      </div>
      <img className="about-photo" src="/teacher-portrait.webp" width="820" height="1230" alt={t.name} />
    </div>
  );
}

function Classes({ t, language }) {
  const contact = localPath(language, "contact");
  return (
    <>
      <p className="intro">{t.intro}</p>
      <div className="grade-grid">
        {grades.map(grade => (
          <article key={grade} className="card">
            <h2>{language === "si" ? grade + " " + t.grade : t.grade + " " + grade}</h2>
            <p>{grade === 11 ? t.revision : t.science}</p>
            <Link href={"/register?grade=" + grade} className="text-link">{t.ask} →</Link>
          </article>
        ))}
      </div>
      <h2 className="spaced-heading">{t.venues}</h2>
      <div className="card-grid">
        {venues.map(venue => <article id={venue.id} className="card" key={venue.id}>
          <h3>{venueLabel(venue, language)}</h3>
          <p>{t.time}</p>
          <Link href={contact + "?venue=" + venue.id + "#enquiry"} className="text-link">{t.askVenue} →</Link>
        </article>)}
      </div>
    </>
  );
}

function Gallery({ t }) {
  return (
    <div className="card-grid gallery">
      <figure><img src="/classroom.webp" width="1100" height="619" alt={t.classroom} /><figcaption>{t.classPhoto}</figcaption></figure>
      <figure><img src="/science-session.webp" width="1100" height="619" alt={t.session} /><figcaption>{t.sessionPhoto}</figcaption></figure>
    </div>
  );
}

function Contact({ t, language, query }) {
  return (
    <div className="contact-grid">
      <aside className="contact-sidebar">
        <div className="card contact-card">
          <h2>{t.name}</h2>
          <p><a href="tel:+94719540250">{phone}</a></p>
          <p><a href={"mailto:" + email}>{email}</a></p>
          <p><a href={facebook}>Facebook →</a></p>
        </div>
        <SubscribeForm language={language} />
      </aside>
      <div className="card" id="enquiry">
        <h2>{t.leadTitle}</h2>
        <p>{t.science} · 6–11</p>
        <Link className="button" href={"/register?" + new URLSearchParams({
          ...(typeof query.grade === "string" ? { grade: query.grade } : {}),
          ...(typeof query.utm_source === "string" ? { utm_source: query.utm_source } : {}),
        })}>{language === "si" ? "ලියාපදිංචි වන්න" : "Open registration"} →</Link>
      </div>
    </div>
  );
}

export async function Section({ language, params, searchParams }) {
  const { section } = await params;
  if (!sectionKeys.includes(section)) notFound();
  const t = words[language];
  return (
    <section className="container content-section interior">
      <h1>{t[section]}</h1>
      {section === "about" && <About t={t} language={language} />}
      {section === "classes" && <Classes t={t} language={language} />}
      {section === "gallery" && <Gallery t={t} />}
      {section === "contact" && <Contact t={t} language={language} query={await searchParams} />}
    </section>
  );
}
