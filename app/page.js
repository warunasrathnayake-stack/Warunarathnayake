import Link from "next/link";
import { venues } from "../lib/content";

export default function Home() {
  return (
    <>
      <section className="hero">
        <div className="container hero-grid">
          <div className="hero-copy">
            <p className="eyebrow"><span /> 6–11 ශ්‍රේණි · සිංහල මාධ්‍යය</p>
            <h1>විද්‍යාවේ<br />හැරවුම් ලක්ෂ්‍යය</h1>
            <p className="hero-name">වරුණ රත්නායක</p>
            <p className="hero-detail">රජයේ පාසල් විද්‍යා ආචාර්ය · මහනුවර සහ පිළිමතලාව</p>
            <div className="actions">
              <Link href="/classes" className="button">පන්ති විස්තර <span aria-hidden="true">↗</span></Link>
              <Link href="/about" className="text-link">ගුරු හැඳින්වීම <span aria-hidden="true">→</span></Link>
            </div>
          </div>
          <figure className="hero-photo">
            <img src="/waruna.webp" width="950" height="1425" alt="වරුණ රත්නායක විද්‍යා ආචාර්ය" fetchPriority="high" />
          </figure>
        </div>
      </section>
      <section className="content-section container">
        <div className="section-heading"><h2>පන්ති පැවැත්වෙන ස්ථාන</h2><Link className="text-link" href="/classes">සියලු පන්ති →</Link></div>
        <div className="card-grid">
          {venues.map(venue => (
            <Link className="card venue" href={`/classes#${venue.id}`} key={venue.id}>
              <div><p className="small-label">{venue.town}</p><h3>{venue.name}</h3></div><span aria-hidden="true">↗</span>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
