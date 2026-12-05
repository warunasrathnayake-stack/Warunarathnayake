import { schedule } from "../lib/schedule";
import { SideMotif } from "./decor";

// Premium glass class timetable / calendar.
// Shows grade, time, venue and deadline per the schedule flyers.
// Day-of-week and deadline values are confirmed with the user before
// being shown — no invented values.

function VenueTable({ venue }) {
  return (
    <div className="sch-venue glass" key={venue.venueKey}>
      <div className="sch-venue-head">
        <span className="sch-venue-dot" aria-hidden="true" />
        <h3>{venue.venue}</h3>
        <span className="sch-venue-count">{venue.rows.length} sessions</span>
      </div>
      <ul className="sch-rows">
        {venue.rows.map((row, index) => (
          <li className="sch-row" key={venue.venueKey + index}>
            <span className="sch-grade">{row.grade}</span>
            <span className="sch-cell sch-time">{row.time}</span>
            <span className="sch-cell sch-group">
              {row.group ? row.group : <span className="sch-dash" aria-hidden="true">–</span>}
            </span>
            <span className="sch-cell sch-day">
              {row.day || <span className="sch-dash" aria-hidden="true">–</span>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function ScheduleCalendar({ language = "en" }) {
  const si = language === "si";
  return (
    <section className="section section-pad" aria-labelledby="schedule-title">
      <SideMotif size={150} tone="#FFCD00" className="float-slow" style={{ top: "10px", right: "-52px", opacity: .45 }} />
      <div className="container section-inner">
        <div className="section-heading rise">
          <div>
            <p className="eyebrow">{si ? "පන්ති වේලාවන්" : "Class timetable"}</p>
            <h2 id="schedule-title">{si ? "පන්ති කලන්ඩාර්" : "Class calendar"}</h2>
          </div>
          <span className="sch-note">{si ? "වේලා / ස්ථාන · දින නියම දැක්වීම" : "Times & venues · day per session"}</span>
        </div>
        <div className="sch-grid">
          {schedule.map((venue) => (
            <VenueTable venue={venue} key={venue.venueKey} />
          ))}
        </div>
        <p className="sch-foot muted">
          {si
            ? "දින සහ නියම දිනයන් තහවුරු කරගැනීමට කළමනාකරණය සමඟ සහයෝග කරන්න."
            : "Days and deadline dates are confirmed with management before being shown."}
        </p>
      </div>
    </section>
  );
}
