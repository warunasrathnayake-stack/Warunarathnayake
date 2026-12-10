import { redirect } from "next/navigation";
import { reviewMode } from "../../../lib/crm-review-mode.mjs";
import Link from "next/link";
import { getOnlineOffice } from "../../../lib/online-office";
import { grades } from "../../../lib/online-classes.mjs";
import { applyRegistrationDates, registrationFilters, registrationQueryParams, registrationSearchTerm } from "../../../lib/office-filters.mjs";
import { signIn } from "./actions";
import ClassesNav from "./classes-nav";

export const dynamic = "force-dynamic";
export const metadata = { title: "Office registrations", robots: { index: false, follow: false } };

const statuses = {
  invalid: "Check your office username and password.",
  unavailable: "Office sign-in is currently unavailable.",
  "link-error": "This link could not be verified. Request a new sign-in link.",
};

const displayedTime = new Intl.DateTimeFormat("en-LK", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Colombo",
});

export default async function AdminPage({ searchParams }) {
  const params = await searchParams;
  const { status } = params;
  const supabase = await getOnlineOffice();
  const review = reviewMode();
  if (review && supabase) redirect("/admin/whatsapp-crm");
  if (!supabase) {
    return (
      <section className="container admin-wrap">
        <div className="card admin-login">
          <h1>{review ? "Waruna CRM preview sign-in" : "Waruna office sign-in"}</h1>
          <p>{review ? "Use the separate preview credentials to inspect synthetic CRM data." : "Use the office email to view student registrations."}</p>
          <form className="lead-form" action={signIn}>
            <label>Office username <input name="email" type="email" autoComplete="username" required /></label>
            <label>Password <input name="password" type="password" autoComplete="current-password" required /></label>
            <button className="button">Sign in</button>
          </form>
          {typeof status === "string" && Object.hasOwn(statuses, status) && <p role="status">{statuses[status]}</p>}
        </div>
      </section>
    );
  }

  const filters = registrationFilters(params);
  const page = filters.page;
  const perPage = 25;
  const from = (page - 1) * perPage;
  let query = supabase.from("waruna_registrations")
    .select("id,grade,student_name,address,city,student_phone,parent_phone,source,consented_at", { count: "exact" });
  if (filters.grade) query = query.eq("grade", filters.grade);
  if (filters.q) {
    const term = registrationSearchTerm(filters.q);
    query = query.or(["student_name", "city", "student_phone", "parent_phone"]
      .map((column) => column + ".ilike.%" + term + "%").join(","));
  }
  query = applyRegistrationDates(query, "consented_at", filters);
  const { data, count, error } = await query
    .order("consented_at", { ascending: false }).order("id", { ascending: false })
    .range(from, from + perPage - 1);
  const pageUrl = (target) => "/admin?" + registrationQueryParams({ ...filters, page: target });

  return (
    <section className="container admin-wrap">
      <ClassesNav active="physical" />
      <h2>Physical Classes</h2>
      <form className="lead-form admin-class-filters" action="/admin">
        <div className="form-row">
          <label>Student name, city or phone <input name="q" defaultValue={filters.q} maxLength={80} /></label>
          <label>Grade <select name="grade" defaultValue={filters.grade ?? ""}>
            <option value="">All grades</option>{grades.map((grade) => <option key={grade}>{grade}</option>)}
          </select></label>
          <label>Received from <input name="from" type="date" defaultValue={filters.from} /></label>
          <label>Received to <input name="to" type="date" defaultValue={filters.to} /></label>
        </div>
        <div className="admin-pages"><button className="button">Apply filters</button><Link href="/admin">Clear</Link></div>
      </form>
      {!error && <p>{count ?? 0} matching physical registrations</p>}
      {error ? <p role="alert">Registrations could not be loaded.</p> : !data.length ? (
        <p>No physical registrations match this page.</p>
      ) : (
        <div className="admin-columns"><table>
          <thead><tr>{["Received (SL time)", "Grade", "Student", "Address & area", "WhatsApp", "Parent phone", "Source", "Reference"].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{data.map(row => <tr key={row.id}>
            <td>{displayedTime.format(new Date(row.consented_at))}</td>
            <td>{row.grade}</td><td>{row.student_name}</td><td>{row.address}, {row.city}</td>
            <td><a href={"tel:" + row.student_phone}>{row.student_phone}</a></td>
            <td><a href={"tel:" + row.parent_phone}>{row.parent_phone}</a></td>
            <td>{row.source}</td><td>{row.id}</td>
          </tr>)}</tbody>
        </table></div>
      )}
      <nav className="admin-pages" aria-label="Registration pages">
        {page > 1 && <Link href={pageUrl(page - 1)}>Previous</Link>}
        {!error && count > page * perPage && <Link href={pageUrl(page + 1)}>Next</Link>}
      </nav>
    </section>
  );
}
