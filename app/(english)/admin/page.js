import Link from "next/link";
import { adminEmail } from "../../../lib/registration";
import { getOfficeClient } from "../../../lib/supabase-auth";
import { requestSignIn, signOut } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Office registrations", robots: { index: false, follow: false } };

const statuses = {
  sent: "Check your inbox for the sign-in link. Open it in the same browser.",
  restricted: "Sign-in is restricted to the Waruna office account.",
  unavailable: "Office sign-in is currently unavailable.",
  "email-error": "The sign-in email could not be sent. Please try again later.",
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
  if (user?.email?.toLowerCase() !== adminEmail || !user.email_confirmed_at) {
    return (
      <section className="container admin-wrap">
        <div className="card admin-login">
          <h1>Waruna office sign-in</h1>
          <p>Use the office email to view student registrations.</p>
          <form className="lead-form" action={requestSignIn}>
            <label>Email address <input name="email" type="email" autoComplete="email" required /></label>
            <button className="button">Email sign-in link</button>
          </form>
          {typeof status === "string" && Object.hasOwn(statuses, status) && <p role="status">{statuses[status]}</p>}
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
    <section className="container admin-wrap">
      <div className="admin-bar"><div><h1>Class registrations</h1>{!error && <p>{count ?? 0} total</p>}</div><form action={signOut}><button className="button">Sign out</button></form></div>
      {error ? <p role="alert">Registrations could not be loaded.</p> : !data.length ? (
        <p>{page === 1 ? "No registrations yet." : "No registrations on this page."}</p>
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
        {page > 1 && <Link href={"/admin?page=" + (page - 1)}>Previous</Link>}
        {!error && count > page * perPage && <Link href={"/admin?page=" + (page + 1)}>Next</Link>}
      </nav>
    </section>
  );
}
