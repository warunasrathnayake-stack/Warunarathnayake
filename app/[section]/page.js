import Link from "next/link";
import { notFound } from "next/navigation";
import LeadForm from "../lead-form";
import SubscribeForm from "../subscribe-form";
import { email, facebook, grades, phone, venues } from "../../lib/content";

const titles = {
  about: "ගුරු හැඳින්වීම",
  classes: "විද්‍යා පන්ති",
  gallery: "පන්ති ඡායාරූප",
  contact: "පන්ති විමසීම්",
};

export const dynamicParams = false;
export function generateStaticParams() {
  return Object.keys(titles).map(section => ({ section }));
}

export async function generateMetadata({ params }) {
  const { section } = await params;
  return { title: titles[section] };
}

function About() {
  return (
    <div className="about-grid">
      <img className="about-photo" src="/waruna.webp" width="950" height="1425" alt="වරුණ රත්නායක" />
      <div className="prose">
        <h2>වරුණ රත්නායක</h2>
        <p className="small-label">රජයේ පාසල් විද්‍යා ආචාර්ය</p>
        <p>මහනුවර සහ පිළිමතලාවේ 6 සිට 11 ශ්‍රේණිය දක්වා සිංහල මාධ්‍යයෙන් විද්‍යාව උගන්වයි. එදිනෙදා උදාහරණ ඔස්සේ විද්‍යා සංකල්ප පැහැදිලි කරන ඔහු, 11 ශ්‍රේණියේ සිසුන්ට පුනරීක්ෂණ හා ප්‍රශ්න පත්‍ර සාකච්ඡා මඟින් සාමාන්‍ය පෙළ විභාගයට සූදානම් වීමට මඟ පෙන්වයි.</p>
        <Link className="button" href="/classes">පන්ති බලන්න →</Link>
      </div>
    </div>
  );
}

function Classes() {
  return (
    <>
      <p className="intro">6 සිට 11 ශ්‍රේණිය දක්වා සිංහල මාධ්‍ය විද්‍යාව. ඔබේ ශ්‍රේණිය සහ ඔබට පහසු ස්ථානය තෝරන්න.</p>
      <div className="grade-grid">
        {grades.map(grade => (
          <article key={grade} className="card">
            <h2>{grade} ශ්‍රේණිය</h2>
            <p>{grade === 11 ? "විද්‍යාව, පුනරීක්ෂණය සහ ප්‍රශ්න පත්‍ර සාකච්ඡා" : "සිංහල මාධ්‍ය විද්‍යාව"}</p>
            <Link href={`/contact?grade=${grade}#enquiry`} className="text-link">පන්තිය ගැන විමසන්න →</Link>
          </article>
        ))}
      </div>
      <h2 className="spaced-heading">පන්ති ස්ථාන</h2>
      <div className="card-grid">
        {venues.map(venue => <article id={venue.id} className="card" key={venue.id}>
          <p className="small-label">{venue.town}</p><h3>{venue.name}</h3>
          <p>පන්ති දින සහ වේලාවන් සඳහා විමසන්න.</p>
          <Link href={`/contact?venue=${venue.id}#enquiry`} className="text-link">මෙම ස්ථානය ගැන විමසන්න →</Link>
        </article>)}
      </div>
    </>
  );
}

function Gallery() {
  return (
    <div className="card-grid gallery">
      <figure><img src="/classroom.webp" width="1100" height="619" alt="විද්‍යා පන්තිය පැවැත්වෙන ශාලාව, පිටුපස සිට" /><figcaption>විද්‍යා පන්තිය</figcaption></figure>
      <figure><img src="/science-session.webp" width="1100" height="619" alt="ශාලාවේ ඉදිරියෙන් විද්‍යා පාඩම උගන්වන වරුණ රත්නායක" /><figcaption>පාඩම අතරතුර</figcaption></figure>
    </div>
  );
}

function Contact({ query }) {
  return (
    <div className="contact-grid">
      <aside className="contact-sidebar">
        <div className="card contact-card">
        <h2>වරුණ රත්නායක</h2>
        <p><a href="tel:+94719540250">{phone}</a></p>
        <p><a href={`mailto:${email}`}>{email}</a></p>
        <p><a href={facebook}>Facebook ↗</a></p>
        </div>
        <SubscribeForm />
      </aside>
      <LeadForm grade={query.grade} venue={query.venue} source={query.utm_source} />
    </div>
  );
}

export default async function Section({ params, searchParams }) {
  const { section } = await params;
  if (!Object.hasOwn(titles, section)) notFound();
  return (
    <section className="container content-section interior">
      <h1>{titles[section]}</h1>
      {section === "about" && <About />}
      {section === "classes" && <Classes />}
      {section === "gallery" && <Gallery />}
      {section === "contact" && <Contact query={await searchParams} />}
    </section>
  );
}
