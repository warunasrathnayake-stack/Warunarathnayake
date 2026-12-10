import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getOnlineOffice } from "../../../../../lib/online-office";
import { crmEnabled } from "../../../../../lib/whatsapp-config";
import { classTypes } from "../../../../../lib/crm-contacts.mjs";
import { registrationFilters } from "../../../../../lib/office-filters.mjs";
import ClassesNav from "../../classes-nav";

export const dynamic = "force-dynamic";
export const metadata = { title: "WhatsApp CRM reports", robots: { index: false, follow: false } };
const dateDisplay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Colombo", year: "numeric", month: "2-digit", day: "2-digit" });
const reportPath = "/admin/whatsapp-crm/reports";

export default async function CrmReports({ searchParams }) {
  if (!crmEnabled()) notFound();
  const client = await getOnlineOffice();
  if (!client) redirect("/admin");
  const { from, to } = registrationFilters(await searchParams);
  const start = from ? from + "T00:00:00+05:30" : null;
  const end = to ? new Date(Date.parse(to + "T00:00:00+05:30") + 86400000).toISOString() : null;
  const [{ data, error }, delivery] = await Promise.all([
    client.rpc("waruna_crm_report", { p_from:start,p_until:end,p_today:dateDisplay.format(new Date()) }),
    client.rpc("waruna_crm_delivery_report", { p_from:start,p_until:end }),
  ]);
  return <section className="container admin-wrap">
    <ClassesNav active="whatsapp" />
    <Link href="/admin/whatsapp-crm">Back to WhatsApp CRM</Link>
    <h2>WhatsApp CRM reports</h2>
    <section className="card">
      <form action={reportPath} className="lead-form">
        <div className="form-row">
          <label>Lead created from <input type="date" name="from" defaultValue={from} /></label>
          <label>Lead created to <input type="date" name="to" defaultValue={to} /></label>
        </div>
        <p>Dates use Sri Lanka time.</p>
        <button className="button">Apply dates</button>
      </form>
      {error ? <p role="alert">Report could not be loaded.</p> : <>
        <dl>
          <dt>Unique phone numbers</dt><dd>{data.unique_contacts}</dd>
          <dt>New WhatsApp leads</dt><dd>{data.new_inquiries}</dd>
          <dt>Unread contacts</dt><dd>{data.unread_contacts}</dd>
          <dt>Registration pending</dt><dd>{data.registration_pending}</dd>
          <dt>Marked registered by office</dt><dd>{data.registered}</dd>
          <dt>Follow-ups due</dt><dd>{data.follow_ups_due}</dd>
        </dl>
        <div className="admin-columns"><table>
          <caption>Class leads by grade and type</caption>
          <thead><tr><th scope="col">Grade</th><th scope="col">Class type</th><th scope="col">Leads</th></tr></thead>
          <tbody>{data.classes.map(({ grade, class_type, leads }) => (
            <tr key={(grade ?? "unknown") + class_type}><td>{grade ?? "Unknown"}</td><td>{classTypes[class_type]}</td><td>{leads}</td></tr>
          ))}</tbody>
        </table></div>
      </>}
    </section>
    <section className="card">
      <h3>Outgoing delivery</h3>
      {delivery.error ? <p role="alert">Delivery counts unavailable.</p> : <dl>
        {["queued","sending","accepted","sent","delivered","read","failed","uncertain","cancelled"].map((status) =>
          <div key={status}><dt>{status}</dt><dd>{delivery.data[status] ?? 0}</dd></div>)}
      </dl>}
    </section>
  </section>;
}
