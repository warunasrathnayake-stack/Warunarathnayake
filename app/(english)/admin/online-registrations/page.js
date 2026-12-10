import Link from "next/link";
import { redirect } from "next/navigation";
import { grades, onlineClasses, registrationStatuses, timetableLabel, validInvite } from "../../../../lib/online-classes.mjs";
import { configuredInvites, getOnlineOffice, onlineFilters, onlineQueryParams, onlineRegistrationEnabled, paymentLabels, queryOnlineRegistrations } from "../../../../lib/online-office";
import { updateOnlineInvite, updateOnlineStatus } from "./actions";
import ClassesNav from "../classes-nav";

export const dynamic = "force-dynamic";
export const metadata = { title: "Online Class Registrations", robots: { index: false, follow: false } };
const path = "/admin/online-registrations";
const perPage = 25;
const dateFormat = new Intl.DateTimeFormat("en-LK", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Colombo",
});
const notices = {
  saved: "Changes saved.",
  error: "Changes could not be saved.",
  "invalid-invite": "Enter a valid WhatsApp group invitation URL.",
};

export default async function OnlineOfficePage({ searchParams }) {
  if (!onlineRegistrationEnabled()) {
    return <section className="container admin-wrap">
      <ClassesNav active="online" />
      <h2>Online Classes</h2>
      <p role="status">Online registration data is unavailable in this environment.</p>
    </section>;
  }
  const supabase = await getOnlineOffice();
  if (!supabase) redirect("/admin");
  const params = await searchParams;
  const filters = onlineFilters(params);
  const from = (filters.page - 1) * perPage;
  const [records, counts, invites] = await Promise.all([
    queryOnlineRegistrations(supabase, filters, true)
      .order("created_at", { ascending: false }).order("id", { ascending: false }).range(from, from + perPage - 1),
    supabase.rpc("online_class_counts"),
    supabase.from("online_class_invites").select("grade,invite_url").order("grade"),
  ]);
  const rows = counts.data ?? [];
  const countFor = (grade, group) => rows.filter((row) => row.grade === grade && (group === undefined || row.class_group === group))
    .reduce((sum, row) => sum + Number(row.count), 0);
  const total = rows.reduce((sum, row) => sum + Number(row.count), 0);
  const links = configuredInvites();
  const savedInvites = new Map((invites.data ?? []).map((row) => [row.grade, row.invite_url]));
  const urlForPage = (page) => path + "?" + onlineQueryParams({ ...filters, page });

  return (
    <section className="container admin-wrap">
      <ClassesNav active="online" />
      <h2>Online Classes</h2>
      {typeof params.notice === "string" && Object.hasOwn(notices, params.notice) && <p role="status">{notices[params.notice]}</p>}
      <section className="card">
        <h2>2027 campaign totals</h2>
        {counts.error ? <p role="alert">Counts could not be loaded.</p> : (
          <div className="admin-columns">
            <table>
              <caption>Total online registrations · {total}</caption>
              <thead><tr>{["Grade", "Total", "Group 1", "Group 2"].map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
              <tbody>{grades.map((grade) => <tr key={grade}>
                <th scope="row">{grade}</th><td>{countFor(grade)}</td>
                {[1, 2].map((group) => <td key={group}>{grade >= 10 ? countFor(grade, group) : "—"}</td>)}
              </tr>)}</tbody>
            </table>
          </div>
        )}
      </section>
      <section className="card">
        <h2>Search registrations</h2>
        <form className="lead-form" action={path}>
          <div className="form-row">
            <label>Code, name, school or phone <input name="q" defaultValue={filters.q} maxLength={80} /></label>
            <label>Grade <select name="grade" defaultValue={filters.grade ?? ""}>
              <option value="">All grades</option>{grades.map((grade) => <option key={grade}>{grade}</option>)}
            </select></label>
            <label>Group <select name="group" defaultValue={filters.group ?? ""}>
              <option value="">All groups</option><option value="1">Group 1</option><option value="2">Group 2</option>
            </select></label>
            <label>Status <select name="status" defaultValue={filters.status ?? ""}>
              <option value="">All statuses</option>
              {registrationStatuses.map((status) => <option key={status}>{status}</option>)}
            </select></label>
            <label>Payment status <select name="payment" defaultValue={filters.payment ?? ""}>
              <option value="">All payment statuses</option>
              {Object.entries(paymentLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select></label>
            <label>Received from <input name="from" type="date" defaultValue={filters.from} /></label>
            <label>Received to <input name="to" type="date" defaultValue={filters.to} /></label>
          </div>
          <div className="admin-pages">
            <button className="button">Apply filters</button>
            <Link href={path}>Clear</Link>
            <a href={path + "/export?" + onlineQueryParams({ ...filters, page: 1 })}>Download CSV for Excel</a>
          </div>
        </form>
        {!records.error && <p>{records.count ?? 0} matching registrations</p>}
        {records.error ? <p role="alert">Registrations could not be loaded.</p> : !records.data.length ? (
          <p>No registrations on this page.</p>
        ) : (
          <div className="admin-columns">
            <table>
              <thead><tr>{["Received (Sri Lanka)", "Class", "Student", "Area / school", "Guardian", "Consent", "Registration status", "Payment status", "Registration code"].map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
              <tbody>{records.data.map((row) => <tr key={row.id}>
                <td>{dateFormat.format(new Date(row.created_at))}</td>
                <td>Grade {row.grade}{row.class_group && <><br />Group {row.class_group}</>}</td>
                <td>{row.student_name}{row.student_phone && <><br />{row.student_phone}</>}</td>
                <td>City: {row.address}<br />School: {row.school}</td>
                <td>{row.guardian_name}<br />WhatsApp: <a href={"tel:" + row.guardian_phone}>{row.guardian_phone}</a>
                  {row.secondary_phone && <><br />Secondary: <a href={"tel:" + row.secondary_phone}>{row.secondary_phone}</a></>}
                </td>
                <td>{row.guardian_consent ? "Received" : "Pending"}</td>
                <td><StatusControl row={row} filters={filters} field="status" label="Registration status"
                  options={registrationStatuses.map((value) => [value, value])} /></td>
                <td><StatusControl row={row} filters={filters} field="payment_status" label="Payment status"
                  options={Object.entries(paymentLabels)} /></td>
                <td>{row.registration_code}</td>
              </tr>)}</tbody>
            </table>
          </div>
        )}
        <nav className="admin-pages" aria-label="Online registration pages">
          {filters.page > 1 && <Link href={urlForPage(filters.page - 1)}>Previous</Link>}
          {!records.error && records.count > filters.page * perPage && <Link href={urlForPage(filters.page + 1)}>Next</Link>}
        </nav>
      </section>
      <section className="card">
        <h2>Online class timetable</h2>
        <ul lang="si">{onlineClasses.map((slot) => <li key={slot.grade + "-" + slot.group}>
          {slot.grade} ශ්‍රේණිය{slot.group && " · කණ්ඩායම " + slot.group} · {timetableLabel(slot)}
        </li>)}</ul>
      </section>
      <section className="card">
        <h2>WhatsApp invitation configuration</h2>
        <p>Grades 10 and 11 each use one invitation URL for both groups.</p>
        {invites.error ? <p role="alert">Invitation configuration could not be loaded.</p> : (
          <div className="form-row">{grades.map((grade) => {
            const value = savedInvites.get(grade) ?? links[grade];
            return <form key={grade} className="lead-form" action={updateOnlineInvite}>
              <input name="grade" type="hidden" value={grade} />
              <label>Grade {grade} invitation <input name="invite" type="url" defaultValue={validInvite(value) ? value : ""} maxLength={80} required /></label>
              <button className="button button-small">Save Grade {grade} link</button>
            </form>;
          })}</div>
        )}
      </section>
    </section>
  );
}


function StatusControl({ row, filters, field, label, options }) {
  return (
    <form action={updateOnlineStatus} className="admin-status-control">
      <input name="id" type="hidden" value={row.id} />
      {Object.entries(filters).map(([key, value]) =>
        <input key={key} name={"filter_" + key} type="hidden" value={value ?? ""} />)}
      <select name={field} aria-label={label + " for " + row.student_name} defaultValue={row[field]}>
        {options.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
      </select>
      <button type="submit">Save</button>
    </form>
  );
}
