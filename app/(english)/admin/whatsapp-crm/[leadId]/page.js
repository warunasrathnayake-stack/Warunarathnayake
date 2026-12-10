import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getOnlineOffice } from "../../../../../lib/online-office";
import { crmEnabled } from "../../../../../lib/whatsapp-config";
import { classTypes, leadStatuses } from "../../../../../lib/crm-contacts.mjs";
import { campaignYear } from "../../../../../lib/online-classes.mjs";
import { addClassLead, markRead, recordConsent, saveLead } from "../actions";
import ClassesNav from "../../classes-nav";

export const dynamic = "force-dynamic";
export const metadata = { title: "WhatsApp enquiry", robots: { index: false, follow: false } };
const pageSize = 30;
const notices = { saved: "Lead saved.", invalid: "Check the details and try again.", error: "The change could not be saved." };

export default async function LeadPage({ params, searchParams }) {
  if (!crmEnabled()) notFound();
  const client = await getOnlineOffice();
  if (!client) redirect("/admin");
  const { leadId } = await params;
  const { result, page } = await searchParams;
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(leadId)) notFound();
  const { data: lead, error } = await client.from("waruna_crm_leads")
    .select("id,grade,class_type,status,follow_up_on,remarks,contact:waruna_crm_contacts(id,phone,display_name,last_inbound_at,last_read_at)").eq("id", leadId).maybeSingle();
  if (error) return <p role="alert">The enquiry could not be loaded.</p>;
  if (!lead) notFound();

  const current = typeof page === "string" && /^\d{1,5}$/.test(page) ? Math.max(1, Number(page)) : 1;
  const start = (current - 1) * pageSize;
  const matching = lead.grade && ["online", "physical"].includes(lead.class_type)
    ? client.rpc("waruna_crm_registration_candidates", { p_lead: lead.id, p_year: campaignYear })
    : null;
  const [{ data: messages, error: messageError }, matches, consent] = await Promise.all([
    client.from("waruna_crm_messages").select("provider_id,kind,body,sent_at,referral_id,referral_type")
      .eq("contact_id", lead.contact.id).order("sent_at", { ascending: false })
      .order("provider_id", { ascending: false }).range(start, start + pageSize),
    matching,
    client.from("waruna_crm_consents").select("decision,recorded_at").eq("contact_id", lead.contact.id)
      .order("recorded_at", { ascending: false }).order("id", { ascending: false }).limit(1).maybeSingle(),
  ]);

  const timestamp = new Intl.DateTimeFormat("en-LK", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Colombo" });
  return <section className="container admin-wrap">
    <ClassesNav active="whatsapp" />
    <Link href="/admin/whatsapp-crm">All enquiries</Link>
    <h2>{lead.contact.display_name || lead.contact.phone}</h2>
    {lead.contact.display_name && <p>{lead.contact.phone}</p>}
    {typeof result === "string" && Object.hasOwn(notices, result) && <p role="status">{notices[result]}</p>}
    <section className="card">
      <h3>Lead details</h3>
      <form action={saveLead} className="lead-form">
        <input type="hidden" name="id" value={lead.id} />
        <div className="form-row">
          <label>Grade <select name="grade" defaultValue={lead.grade ?? ""}>
            <option value="">Unknown</option>
            {[6, 7, 8, 9, 10, 11].map((n) => <option key={n} value={n}>Grade {n}</option>)}
          </select></label>
          <label>Class type <select name="classType" defaultValue={lead.class_type}>
            {Object.entries(classTypes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select></label>
          <label>Status <select name="status" defaultValue={lead.status}>
            {Object.entries(leadStatuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select></label>
          <label>Next follow-up <input name="followUp" type="date" defaultValue={lead.follow_up_on ?? ""} /></label>
        </div>
        <label>Office notes <textarea name="remarks" maxLength={1500} rows={3} defaultValue={lead.remarks ?? ""} /></label>
        <button className="button">Save lead</button>
      </form>
    </section>
    {matches && <section className="card">
      <h3>Registration check</h3>
      {matches.error ? <p role="alert">Registrations could not be checked.</p> : (
        <p>{matches.data} matching registration{Number(matches.data) === 1 ? "" : "s"} for this grade, class type and guardian number. Confirm the student before changing lead status.</p>
      )}
    </section>}
    <section className="card">
      <h3>Add another class for this contact</h3>
      <form action={addClassLead} className="lead-form">
        <input type="hidden" name="id" value={lead.id} />
        <div className="form-row">
          <label>Grade <select name="grade" required defaultValue="">
            <option value="">Choose grade</option>
            {[6, 7, 8, 9, 10, 11].map((n) => <option key={n} value={n}>Grade {n}</option>)}
          </select></label>
          <label>Class type <select name="classType" required defaultValue="">
            <option value="">Choose class type</option>
            {Object.entries(classTypes).filter(([key]) => key !== "unknown").map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select></label>
        </div>
        <button className="button">Add class lead</button>
      </form>
    </section>
    <section className="card">
      <h3>WhatsApp marketing consent</h3>
      {consent.error ? <p role="alert">Consent history could not be loaded.</p> : <p>{consent.data
        ? (consent.data.decision === "opted_in" ? "Opted in" : "Opted out") + " · " + timestamp.format(new Date(consent.data.recorded_at))
        : "No marketing consent recorded."}</p>}
      <p>This decision applies to the number across all grades. Record opt-in only after the guardian has expressly agreed to receive WhatsApp marketing.</p>
      <form action={recordConsent} className="lead-form">
        <input type="hidden" name="id" value={lead.id} />
        <div className="form-row">
          <label>Decision <select required name="decision" defaultValue="">
            <option value="">Choose decision</option><option value="opted_in">Opt in</option><option value="opted_out">Opt out</option>
          </select></label>
          <label>How the guardian confirmed <input name="evidence" required minLength={3} maxLength={400} /></label>
        </div>
        <button className="button">Record consent decision</button>
      </form>
    </section>
    <section className="card">
      <h3>Incoming message history</h3>
      {!messageError && lead.contact.last_inbound_at && (!lead.contact.last_read_at || new Date(lead.contact.last_read_at) < new Date(lead.contact.last_inbound_at)) &&
        <form action={markRead}>
          <input type="hidden" name="id" value={lead.id} />
          <input type="hidden" name="seenAt" value={lead.contact.last_inbound_at} />
          <button className="button">Mark read</button>
        </form>}
      {messageError ? <p role="alert">Messages could not be loaded.</p> : <>
        {!messages.length && <p>No messages on this page.</p>}
        {messages.slice(0, pageSize).map((message) => <article key={message.provider_id} className="card">
          <small>{timestamp.format(new Date(message.sent_at))}</small>
          <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{message.body || "[" + message.kind + "]"}</p>
          {message.referral_id && <small>Meta referral · {message.referral_type || "unknown"} · {message.referral_id}</small>}
        </article>)}
        <div className="admin-pages">
          {current > 1 && <Link href={"?page=" + (current - 1)}>Newer messages</Link>}
          {messages.length > pageSize && <Link href={"?page=" + (current + 1)}>Older messages</Link>}
        </div>
      </>}
    </section>
  </section>;
}
