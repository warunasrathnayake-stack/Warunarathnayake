import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getOnlineOffice } from "../../../../lib/online-office";
import { ceyteqTestPhone, ceyteqTestProfile, crmEnabled, sharedWarunaProfile, whatsappConfig } from "../../../../lib/whatsapp-config";
import { classTypes, leadStatuses } from "../../../../lib/crm-contacts.mjs";
import { testConnection } from "./actions";
import LiveUpdates from "./live-updates";
import ClassesNav from "../classes-nav";

const path = "/admin/whatsapp-crm";
const pageSize = 25;
const connectionResults = {
  pending: "The server needs a valid Phone Number ID and Meta access token.",
  accepted: "Meta accepted access to the configured phone profile.",
  denied: "Meta denied the token or its permissions for this phone profile.",
  error: "Meta could not confirm access to the phone profile.",
};

export const dynamic = "force-dynamic";
export const metadata = { title: "WhatsApp CRM", robots: { index: false, follow: false } };

export default async function WhatsAppCrm({ searchParams }) {
  if (!crmEnabled()) notFound();
  const client = await getOnlineOffice();
  if (!client) redirect("/admin");
  const { grade, type, status, ends, page, meta } = await searchParams;
  const selectedGrade = [6, 7, 8, 9, 10, 11].find((value) => String(value) === grade);
  const selectedType = typeof type === "string" && Object.hasOwn(classTypes, type) ? type : "";
  const selectedStatus = typeof status === "string" && Object.hasOwn(leadStatuses, status) ? status : "";
  const lastFour = typeof ends === "string" && /^\d{4}$/.test(ends) ? ends : "";
  const current = typeof page === "string" && /^\d{1,5}$/.test(page) ? Math.max(1, Number(page)) : 1;
  let query = client.from("waruna_crm_leads")
    .select("id,grade,class_type,status,source,follow_up_on,contact:waruna_crm_contacts!inner(phone,display_name,last_inbound_at,last_read_at)", { count: "exact" });
  if (selectedGrade) query = query.eq("grade", selectedGrade);
  if (selectedType) query = query.eq("class_type", selectedType);
  if (selectedStatus) query = query.eq("status", selectedStatus);
  if (lastFour) query = query.like("contact.phone", "%" + lastFour);
  const start = (current - 1) * pageSize;
  const [rows, contacts, lastEvent] = await Promise.all([
    query.order("waruna_crm_contacts(last_inbound_at)", { ascending: false, nullsFirst: false })
      .order("id", { ascending: false }).range(start, start + pageSize - 1),
    client.from("waruna_crm_contacts").select("id", { count: "exact", head: true }),
    client.from("waruna_crm_messages").select("received_at").order("received_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const timestamp = new Intl.DateTimeFormat("en-LK", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Colombo" });
  const config = whatsappConfig();
  const shared = sharedWarunaProfile();
  const temporary = ceyteqTestProfile();
  const configured = !!(config.accountId && config.phoneNumberId && config.appSecret && config.verifyToken);
  const pageLink = (number) => path + "?" + new URLSearchParams({
    grade: selectedGrade || "", type: selectedType, status: selectedStatus, ends: lastFour, page: number,
  });

  return <section className="container admin-wrap">
    <ClassesNav active="whatsapp" />
    <h2>WhatsApp CRM</h2>
    <LiveUpdates />
    <section className="card">
      <h3>Connect WhatsApp Business</h3>
      <p>{(temporary || shared) ? (shared ? "Approved shared sender · " : "CEYTEQ test sender · ") + ceyteqTestPhone : "+94 75 092 0250"}</p>
      <p>{configured ? "Webhook credentials configured." : "Webhook credentials pending."}</p>
      <form action={testConnection}><button className="button">Test Meta access</button></form>
      {typeof meta === "string" && Object.hasOwn(connectionResults, meta) && <p role="status">{connectionResults[meta]}</p>}
      <p>{lastEvent.error ? "Webhook history unavailable." : lastEvent.data
        ? "Last captured message · " + timestamp.format(new Date(lastEvent.data.received_at))
        : "Waiting for the first received message."}</p>
    </section>
    <section className="card">
      <h3>Leads and conversations</h3>
      <div className="admin-pages">{!temporary && <Link href={path + "/import"}>Import contacts</Link>}<Link href={path + "/reports"}>Reports</Link>{!temporary && !shared && <Link href={path + "/campaigns"}>Campaigns</Link>}<Link href={path + "/settings"}>Settings</Link>{!temporary && <Link href={path + "/meta-leads"}>Meta Lead Ads &amp; review</Link>}<a href="/api/whatsapp/export">Export CSV</a></div>
      {contacts.error ? <p role="alert">Contact count could not be loaded.</p> : <p>{contacts.count} unique contacts</p>}
      <form action={path} className="lead-form">
        <div className="form-row">
          <label>Last four phone digits <input name="ends" inputMode="numeric" pattern="[0-9]{4}" defaultValue={lastFour} maxLength={4} /></label>
          <label>Grade <select name="grade" defaultValue={selectedGrade || ""}>
            <option value="">All grades</option>
            {[6, 7, 8, 9, 10, 11].map((n) => <option key={n} value={n}>Grade {n}</option>)}
          </select></label>
          <label>Class type <select name="type" defaultValue={selectedType}>
            <option value="">All class types</option>
            {Object.entries(classTypes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select></label>
          <label>Status <select name="status" defaultValue={selectedStatus}>
            <option value="">All statuses</option>
            {Object.entries(leadStatuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select></label>
        </div>
        <div className="admin-pages"><button className="button">Apply filters</button><Link href={path}>Clear filters</Link></div>
      </form>
      {rows.error
        ? <p role="alert">Enquiries could not be loaded.</p> : <>
          <p>{rows.count} matching leads</p>
          {!!rows.data.length && <div className="admin-columns"><table>
            <thead><tr>{["Contact", "Class", "Source", "Status", "Last message", "Follow-up"].map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>{rows.data.map((row) => <tr key={row.id}>
              <td><Link href={path + "/" + row.id}>{row.contact.display_name || row.contact.phone}</Link>
                {row.contact.display_name && <><br />{row.contact.phone}</>}
              </td>
              <td>{classTypes[row.class_type]}{row.grade && <> · Grade {row.grade}</>}</td>
              <td>{row.source === "meta_lead_ads" ? "Meta Lead Ads" : row.source === "office_import" ? "Office import" : "WhatsApp"}</td>
              <td>{leadStatuses[row.status]}</td>
              <td>{row.contact.last_inbound_at ? timestamp.format(new Date(row.contact.last_inbound_at)) : "—"}
                {row.contact.last_inbound_at && (!row.contact.last_read_at || new Date(row.contact.last_read_at) < new Date(row.contact.last_inbound_at)) && <><br /><strong>Unread</strong></>}
              </td>
              <td>{row.follow_up_on || "—"}</td>
            </tr>)}</tbody>
          </table></div>}
          <div className="admin-pages">
            {current > 1 && <Link href={pageLink(current - 1)}>Previous</Link>}
            {current * pageSize < rows.count && <Link href={pageLink(current + 1)}>Next</Link>}
          </div>
        </>}
    </section>
  </section>;
}
