import Link from "next/link";
import { notFound } from "next/navigation";
import SubscribeForm from "./subscribe-form";
import { email, facebook, grades, phone, venues } from "../lib/content";
import { localPath, sectionKeys, words } from "../lib/locale";
import { CornerFlourish, DotCluster, Mandala, RadialBurst, SideMotif } from "./decor";
import BranchLogo from "./branch-logo";
import ScheduleCalendar from "./schedule-calendar";

export function Home({ language }) {
  const t = words[language];
  const classes = localPath(language, "classes");
  return (
    <>
      <section className="hero section">
        <Mandala size={300} tone="#FFCD00" className="float-slow" style={{ top: "-70px", right: "-60px", opacity: .38 }} />
        <DotCluster size={130} className="float-slower" style={{ top: "18%", left: "-42px", opacity: .8 }} />
        <div className="container hero-grid">
          <div className="hero-copy rise">
            <div className="logo-stage">
              <BranchLogo language={language} />
            </div>
            <p className="eyebrow">{t.seminar}</p>
            <h1>{t.hero}</h1>
            <p className="hero-detail">{t.heroText}</p>
            <div className="hero-event">
              <span className="dot" aria-hidden="true" />
              <span><strong>{t.eventTitle}</strong> · <time dateTime="2026-12-05">{t.eventDate}</time> · {t.eventVenue}</span>
            </div>
            <div className="hero-actions">
              <Link className="btn" href="/register">{language === "si" ? "ලියාපදිංචි වන්න" : "Register for classes"} <span aria-hidden="true">→</span></Link>
              <Link className="text-link" href={classes}>{t.explore} <span aria-hidden="true">→</span></Link>
            </div>
            <div className="hero-band" aria-label={t.science}>
              <span className="band-chip"><b>6</b><span>{t.grade}</span></span>
              <span className="band-chip"><b>7</b><span>{t.grade}</span></span>
              <span className="band-chip"><b>8</b><span>{t.grade}</span></span>
              <span className="band-chip"><b>9</b><span>{t.grade}</span></span>
              <span className="band-chip"><b>10</b><span>{t.grade}</span></span>
              <span className="band-chip gold"><b>11</b><span>{t.grade}</span></span>
            </div>
          </div>
        </div>
      </section>

      <ScheduleCalendar language={language} />

      <section className="section section-pad">
        <SideMotif size={150} tone="#3468A8" className="float-slow" style={{ top: "20px", left: "-52px", opacity: .5 }} />
        <div className="container section-inner">
          <div className="section-heading rise">
            <h2>{t.venues}</h2>
            <Link className="more" href={classes}>{t.allClasses} →</Link>
          </div>
          <div className="card-grid">
            {venues.map((venue, index) => (
              <Link className="card venue-card hoverable rise" style={{ animationDelay: `${index * 60}ms` }} href={classes + "#" + venue.id} key={venue.id}>
                <h3>{venueLabel(venue, language)}</h3>
                <span className="arrow" aria-hidden="true">→</span>
              </Link>
            ))}
          </div>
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
      <div className="prose rise">
        <p className="eyebrow">{t.role}</p>
        <h2>{t.name}</h2>
        <p>{t.bio}</p>
        <p className="credential">{t.qualifier}</p>
        <Link className="btn btn-dark" href={localPath(language, "classes")}>{t.explore} →</Link>
      </div>
      <div className="rise-d1" style={{ position: "relative" }}>
        <img className="about-photo" src="/teacher-portrait.webp" width="820" height="1230" alt={t.name} />
        <CornerFlourish size={120} tone="#FFCD00" className="float-slow" style={{ top: "-22px", right: "-30px", opacity: .55 }} />
      </div>
    </div>
  );
}

function Classes({ t, language }) {
  const contact = localPath(language, "contact");
  return (
    <>
      <p className="intro muted">{t.intro}</p>
      <div className="grade-grid">
        {grades.map((grade, index) => (
          <article key={grade} className="card hoverable rise" style={{ animationDelay: `${index * 60}ms` }}>
            <p className="eyebrow">Grade {grade}</p>
            <h2>{language === "si" ? grade + " " + t.grade : t.grade + " " + grade}</h2>
            <p>{grade === 11 ? t.revision : t.science}</p>
            <Link href={"/register?grade=" + grade} className="text-link">{t.ask} →</Link>
          </article>
        ))}
      </div>
      <h2 className="spaced-heading">{t.venues}</h2>
      <div className="card-grid">
        {venues.map((venue, index) => (
          <article id={venue.id} key={venue.id} className="card hoverable rise" style={{ animationDelay: `${index * 60}ms` }}>
            <h3>{venueLabel(venue, language)}</h3>
            <p>{t.time}</p>
            <Link href={contact + "?venue=" + venue.id + "#enquiry"} className="text-link">{t.askVenue} →</Link>
          </article>
        ))}
      </div>
    </>
  );
}

function Gallery({ t }) {
  return (
    <div className="card-grid gallery">
      <figure className="rise">
        <img src="/classroom.webp" width="1100" height="619" alt={t.classroom} />
        <figcaption>{t.classPhoto}</figcaption>
      </figure>
      <figure className="rise-d1">
        <img src="/science-session.webp" width="1100" height="619" alt={t.session} />
        <figcaption>{t.sessionPhoto}</figcaption>
      </figure>
    </div>
  );
}

function Contact({ t, language, query }) {
  return (
    <div className="contact-grid">
      <aside className="contact-sidebar">
        <div className="card contact-card glass-strong">
          <h2>{t.name}</h2>
          <p><a href="tel:+94719540250">{phone}</a></p>
          <p><a href={"mailto:" + email}>{email}</a></p>
          <p><a href={facebook} target="_blank" rel="noopener noreferrer">Facebook →</a></p>
        </div>
        <SubscribeForm language={language} />
      </aside>
      <div className="card glass-strong rise" id="enquiry" style={{ position: "relative" }}>
        <RadialBurst size={220} tone="#FFCD00" className="float-slow" style={{ top: "-70px", right: "-70px", opacity: .18 }} />
        <h2>{t.leadTitle}</h2>
        <p className="form-sub">{t.science} · 6–11</p>
        <Link className="btn btn-gold" href={"/register?" + new URLSearchParams({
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
    <section className="container interior section">
      <CornerFlourish size={130} tone="#D90416" className="float-slow" style={{ top: "0", right: "-34px", opacity: .22 }} />
      <h1 className="rise">{t[section]}</h1>
      {section === "about" && <About t={t} language={language} />}
      {section === "classes" && <Classes t={t} language={language} />}
      {section === "gallery" && <Gallery t={t} />}
      {section === "contact" && <Contact t={t} language={language} query={await searchParams} />}
    </section>
  );
}
