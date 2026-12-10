import { randomUUID } from "node:crypto";
import { reviewMode } from "../../../../../lib/crm-review-mode.mjs";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getOnlineOffice } from "../../../../../lib/online-office";
import { crmEnabled, sharedWarunaProfile, whatsappConfig } from "../../../../../lib/whatsapp-config";
import { classTypes, leadStatuses } from "../../../../../lib/crm-contacts.mjs";
import { campaignYear } from "../../../../../lib/online-classes.mjs";
import { addClassLead, markRead, recordConsent, saveLead } from "../actions";
import { approvedTemplates, cloudConfig } from "../../../../../lib/whatsapp-cloud.mjs";
import { compose, flagTest, linkOnline, sendGroupInvite } from "../messaging-actions";
import LiveUpdates from "../live-updates";
import { assignConversation, revokeConversation } from "../conversation-actions";
import ClassesNav from "../../classes-nav";

export const dynamic = "force-dynamic";
export const metadata = { title: "WhatsApp enquiry", robots: { index: false, follow: false } };
const pageSize = 30;
const sendNotices = {
  assigned: "Conversation assigned for seven days. Only linked WhatsApp replies can enter this conversation.",
  "assignment-invalid": "Assignment could not be verified. Classify the lead and select a current approved Waruna enquiry.",
  "assignment-revoked": "Conversation assignment revoked.",
  accepted: "Meta accepted your message. Delivery will update here.",
  failed: "Meta did not accept this message. Review the status before sending again.",
  uncertain: "Meta did not confirm the outcome. Verify it before resending.",
  disabled: "Messaging is disabled for this environment or recipient.",
  invalid: "Check the content, file or registration code.",
  linked: "Verified registration linked and CRM status updated.",
  "link-rejected": "No eligible registration matched this code, grade and guardian number.",
  "consent-or-window": "This recipient is ineligible, has opted out or needs an approved template.",
  "sender-unverified": "Could not verify the configured sender.",
  "upload-failed": "Meta rejected the attachment.",
  "database-error": "Could not update the message queue.",
  cancelled: "The message was cancelled because eligibility changed.",
  empty: "The message was already processed or is currently sending.",
  updated: "Test contact setting saved.",
};
const notices = { saved: "Lead saved.", invalid: "Check the details and try again.", error: "The change could not be saved." };

export default async function LeadPage({ params, searchParams }) {
  if (!crmEnabled()) notFound();
  const client = await getOnlineOffice();
  if (!client) redirect("/admin");
  const { leadId } = await params;
  const { result, page, message } = await searchParams;
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(leadId)) notFound();
  const { data: lead, error } = await client.from("waruna_crm_leads")
    .select("id,grade,class_type,status,follow_up_on,remarks,online_registration_id,contact:waruna_crm_contacts(id,phone,display_name,last_inbound_at,last_read_at,is_test)").eq("id", leadId).maybeSingle();
  if (error) return <p role="alert">The enquiry could not be loaded.</p>;
  if (!lead) notFound();

  const current = typeof page === "string" && /^\d{1,5}$/.test(page) ? Math.max(1, Number(page)) : 1;
  const start = (current - 1) * pageSize;
  const matching = lead.grade && ["online", "physical"].includes(lead.class_type)
    ? client.rpc("waruna_crm_registration_candidates", { p_lead: lead.id, p_year: campaignYear })
    : null;
  const config = cloudConfig();
  const shared = sharedWarunaProfile();
  const sender = shared ? whatsappConfig() : null;
  const [{ data: messages, error: messageError }, matches, consent, outgoing, templates, metaOrigin, assignments, anchors] = await Promise.all([
    client.from("waruna_crm_messages").select("provider_id,kind,body,sent_at,referral_id,referral_type,media_id,ctwa_clid")
      .eq("contact_id", lead.contact.id).order("sent_at", { ascending: false })
      .order("provider_id", { ascending: false }).range(start, start + pageSize),
    matching,
    client.from("waruna_crm_consents").select("decision,recorded_at").eq("contact_id", lead.contact.id)
      .order("recorded_at", { ascending: false }).order("event_order", { ascending: false }).limit(1).maybeSingle(),
    client.from("waruna_crm_outbox").select("id,kind,payload,status,created_at,result_code").eq("contact_id",lead.contact.id)
      .order("created_at",{ ascending:false }).order("id",{ ascending:false }).range(start,start+pageSize),
    config?.sending ? approvedTemplates(config) : null,
    client.from("waruna_crm_meta_lead_events").select("provider_id,platform,ad_id,form_id,received_at").eq("contact_id",lead.contact.id)
      .order("received_at",{ ascending:false }).limit(10),
    shared ? client.from("waruna_crm_conversation_assignments").select("id,lead_id,expires_at")
      .eq("contact_id",lead.contact.id).eq("phone_number_id",sender.phoneNumberId ?? "")
      .is("revoked_at",null).gt("expires_at",new Date().toISOString()).order("expires_at",{ ascending:false }).limit(1).maybeSingle() : null,
    shared ? client.from("waruna_crm_messages").select("provider_id,sent_at")
      .eq("contact_id",lead.contact.id).eq("referral_phone_number_id",sender.phoneNumberId ?? "").eq("referral_type","ad")
      .in("referral_id",[...sender.warunaAdIds]).gte("sent_at",new Date(Date.now()-7*86400000).toISOString())
      .order("sent_at",{ ascending:false }).limit(15) : null,
  ]);

  const timestamp = new Intl.DateTimeFormat("en-LK", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Colombo" });
  return <section className="container admin-wrap">
    <ClassesNav active="whatsapp" />
    <Link href="/admin/whatsapp-crm">All enquiries</Link>
    <LiveUpdates contact={lead.contact.id} />
    <h2>{lead.contact.display_name || lead.contact.phone}</h2>
    {lead.contact.display_name && <p>{lead.contact.phone}</p>}
    {typeof result === "string" && Object.hasOwn(notices, result) && <p role="status">{notices[result]}</p>}
    {typeof message === "string" && Object.hasOwn(sendNotices,message) && <p role="status">{sendNotices[message]}</p>}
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
    {lead.class_type === "online" && lead.grade && <section className="card">
      <h3>Verify an online registration</h3>
      {lead.online_registration_id ? <>
        <p>Registration linked to this lead.</p>
        {config?.sending && config.production && !config.shared && <form action={sendGroupInvite} className="lead-form">
          <input type="hidden" name="lead" value={lead.id} />
          <input type="hidden" name="request" value={randomUUID()} />
          <button className="button">Send Grade {lead.grade} group invitation</button>
        </form>}
      </> : <form action={linkOnline} className="lead-form">
        <input type="hidden" name="lead" value={lead.id} />
        <label>Registration code <input name="code" required maxLength={24} placeholder="SOCR101" /></label>
        <label><input name="verified" type="checkbox" required /> I verified the student and registration code in the office records.</label>
        <button className="button">Link verified registration</button>
      </form>}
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
      <h3>Test contact</h3>
      <form action={flagTest} className="lead-form">
        <input type="hidden" name="lead" value={lead.id} />
        <label><input type="checkbox" name="test" defaultChecked={lead.contact.is_test} /> Exclude this number from campaigns as a test contact</label>
        <button className="button">Save test setting</button>
      </form>
    </section>
    {shared && <section className="card">
      <h3>Verify and assign a Waruna conversation</h3>
      <p>Check the enquiry, contact and class in the authorized Meta inbox. After assignment, ask the contact to use WhatsApp’s Reply action on an existing Waruna message. Unquoted or unrelated messages remain in Meta for staff review.</p>
      <p><a href="https://business.facebook.com/latest/inbox/" target="_blank" rel="noreferrer">Open Meta Business Suite inbox</a></p>
      {assignments?.error || anchors?.error ? <p role="alert">Assignment records are unavailable.</p> : <>
        {assignments?.data && <form action={revokeConversation} className="lead-form">
          <input type="hidden" name="lead" value={lead.id} />
          <input type="hidden" name="assignment" value={assignments.data.id} />
          <p>{assignments.data.lead_id === lead.id ? "Assigned to this lead" : "Assigned to another lead for this contact"} until {timestamp.format(new Date(assignments.data.expires_at))}.</p>
          <button className="button">Revoke assignment</button>
        </form>}
        {!!anchors?.data?.length && lead.grade && lead.class_type !== "unknown" && <form action={assignConversation} className="lead-form">
          <input type="hidden" name="lead" value={lead.id} />
          <label>Verified originating Waruna enquiry <select name="anchor" required defaultValue="">
            <option value="">Choose a message</option>
            {anchors.data.map((anchor) => <option key={anchor.provider_id} value={anchor.provider_id}>{timestamp.format(new Date(anchor.sent_at))}</option>)}
          </select></label>
          <label><input type="checkbox" name="confirmed" required /> I checked the Waruna enquiry, contact and class in Meta.</label>
          <button className="button">Assign verified conversation</button>
        </form>}
        {!anchors?.data?.length && <p>There is no recent approved Waruna ad enquiry to assign for this contact.</p>}
        {!!anchors?.data?.length && (!lead.grade || lead.class_type === "unknown") && <p>Set a grade and class type to assign this enquiry.</p>}
      </>}
    </section>}
    <section className="card">
      <h3>Send a WhatsApp message</h3>
      {config?.sending && (!shared || assignments?.data?.lead_id === lead.id) ? <form action={compose} className="lead-form">
        <input type="hidden" name="lead" value={lead.id} />
        <input type="hidden" name="request" value={randomUUID()} />
        <label>Message or attachment caption <textarea name="body" rows={4} maxLength={4096} /></label>
        <label>Image or PDF up to 768 KB <input type="file" name="media" accept="image/jpeg,image/png,application/pdf" /></label>
        {!!templates?.length && <label>Approved template <select name="template" defaultValue="">
          <option value="">No template</option>
          {templates.map((template) => <option key={template.id} value={template.id}>{template.name} · {template.language}</option>)}
        </select></label>}
        <p>Use a template on its own. Text and media replies require an open 24-hour conversation. Template sends require recorded opt-in.</p>
        <button className="button">Send message</button>
      </form> : reviewMode() ? <div className="lead-form">
      <label>Message or attachment caption <textarea rows={4} placeholder="Message composer preview" disabled /></label>
      <label>Image or PDF <input type="file" disabled /></label>
      <button className="button" disabled>Send message</button>
      <p>Message delivery is disabled in this review.</p>
    </div> : <p>{shared && config?.sending ? "Assign the verified conversation to this lead to enable replies." : "Messaging is disabled in this environment."}</p>}
    </section>
    {!!metaOrigin.data?.length && <section className="card">
      <h3>Meta lead sources</h3>
      <ul>{metaOrigin.data.map((event) => <li key={event.provider_id}>
        {event.platform === "ig" ? "Instagram" : event.platform === "fb" ? "Facebook" : "Meta"} form {event.form_id}
        {event.ad_id ? " · Ad " + event.ad_id : ""} · {timestamp.format(new Date(event.received_at))}
      </li>)}</ul>
    </section>}
    <section className="card">
      <h3>Outgoing message history</h3>
      {outgoing.error ? <p role="alert">Outgoing history unavailable.</p> : <>
        {!outgoing.data.length && <p>No outgoing messages on this page.</p>}
        {outgoing.data.slice(0,pageSize).map((job) => <article className="card" key={job.id}>
          <small>{timestamp.format(new Date(job.created_at))} · {job.status}{job.result_code ? " · Meta " + job.result_code : ""}</small>
          <p style={{ whiteSpace: "pre-wrap", overflowWrap:"anywhere" }}>{job.payload.body || job.payload.caption || job.payload.name || job.kind}</p>
        </article>)}
      </>}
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
          {message.media_id && <a href={"/api/whatsapp/media?id=" + encodeURIComponent(message.provider_id)}>Download attachment</a>}
          {message.referral_id && <small>Meta referral · {message.referral_type || "unknown"} · {message.referral_id}{message.ctwa_clid ? " · Click attribution recorded" : ""}</small>}
        </article>)}
        <div className="admin-pages">
          {current > 1 && <Link href={"?page=" + (current - 1)}>Newer messages</Link>}
          {(messages.length > pageSize || outgoing.data?.length > pageSize) && <Link href={"?page=" + (current + 1)}>Older messages</Link>}
        </div>
      </>}
    </section>
  </section>;
}
