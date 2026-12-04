import Link from "next/link";
import { adminEmail } from "../../../lib/registration";
import { getOfficeClient } from "../../../lib/supabase-auth";
import { signIn, signOut } from "./actions";
import { CornerFlourish, Mandala } from "../../../components/decor";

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
  const { status, page: requestedPage } = await searchParams;
  const supabase = await getOfficeClient();
  const authResponse = supabase ? await supabase.auth.getUser() : null;
  const user = authResponse?.data?.user;
  if (user?.email?.toLowerCase() !== (process.env.OFFICE_LOGIN_EMAIL ?? adminEmail) || !user.email_confirmed_at) {
    return (
      <section className="container admin-wrap section">
        <Mandala size={220} tone="#FFCD00" className="float-slow" style={{ top: "-60px", right: "-50px", opacity: .14 }} />
        <div className="glass admin-login">
          <h1>Waruna office sign-in</h1>
          <p className="form-sub">Use the office email to view student registrations.</p>
          <form className="field-group" action={signIn}>
            <label className="field">Office username <input name="email" type="email" autoComplete="username" required /></label>
            <label className="field">Password <input name="password" type="password" autoComplete="current-password" required /></label>
            <button className="btn">Sign in</button>
          </form>
          {typeof status === "string" && Object.hasOwn(statuses, status) && <p role="status" className="status error">{statuses[status]}</p>}
        </div>
      </section>
    );
  }

  const requested = Number(requestedPage);
  const page = Number.isSafeInteger(requested) && requested > 0 ? Math.min(requested, 10000) : 1;
  const perPage = 25;
  const from = (page - 1) * perPage;
  const { data, count, error } = await supabase.from("waruna_registrations")
    .select("id,grade,student_name,address,city,student_phone,parent_phone,source,consented_at", { count: "exact" })
    .order("consented_at", { ascending: false }).order("id", { ascending: false })
    .range(from, from + perPage - 1);

  return (
    <section className="container admin-wrap section">
      <CornerFlourish size={120} tone="#FFCD00" className="float-slow" style={{ top: "-20px", right: "-26px", opacity: .25 }} />
      <div className="admin-bar glass">
        <div><h1>Class registrations</h1>{!error && <p className="total">{count ?? 0} total</p>}</div>
        <form action={signOut}><button className="btn btn-ghost btn-sm">Sign out</button></form>
      </div>
      {error ? <p role="alert" className="status error">Registrations could not be loaded.</p> : !data.length ? (
        <p className="muted">{page === 1 ? "No registrations yet." : "No registrations on this page."}</p>
      ) : (
        <div className="admin-columns glass">
          <table className="admin-table">
            <thead><tr>{["Received (SL time)", "Grade", "Student", "Address & area", "WhatsApp", "Parent phone", "Source", "Reference"].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>{data.map(row => <tr key={row.id}>
              <td>{displayedTime.format(new Date(row.consented_at))}</td>
              <td>{row.grade}</td><td>{row.student_name}</td><td>{row.address}, {row.city}</td>
              <td><a href={"tel:" + row.student_phone}>{row.student_phone}</a></td>
              <td><a href={"tel:" + row.parent_phone}>{row.parent_phone}</a></td>
              <td>{row.source}</td><td className="num">{row.id}</td>
            </tr>)}</tbody>
          </table>
        </div>
      )}
      <nav className="admin-pages" aria-label="Registration pages">
        {page > 1 && <Link className="text-link" href={"/admin?page=" + (page - 1)}>Previous</Link>}
        {!error && count > page * perPage && <Link className="text-link" href={"/admin?page=" + (page + 1)}>Next</Link>}
      </nav>
    </section>
  );
}
