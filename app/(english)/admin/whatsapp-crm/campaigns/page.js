import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getOnlineOffice } from "../../../../../lib/online-office";
import { ceyteqTestProfile, crmEnabled, sharedWarunaProfile } from "../../../../../lib/whatsapp-config";
import { cloudConfig, registrationTemplates, templateDigest } from "../../../../../lib/whatsapp-cloud.mjs";
import ClassesNav from "../../classes-nav";
import ApprovalForm from "./approval-form";
import { cancelCampaign, processQueue, setCampaignState } from "../messaging-actions";

export const dynamic = "force-dynamic";
const path = "/admin/whatsapp-crm/campaigns";
const messages = {
  image: "Choose a JPEG or PNG for an approved image template. Text templates use their approved body alone.",
  "upload-failed": "Meta could not accept the selected campaign image.",
  paused: "Campaign paused. Messages already in flight can still be delivered.",
  resumed: "Campaign resumed.",
  deferred: "The provider rate-limited dispatch. The queue will retry the explicit rejection after cooldown.",
  "campaign-cancelled": "Queued campaign messages were cancelled. Messages already in flight still follow Meta delivery.",
  invalid: "Confirm the recipient count and choose a grade and template.",
  template: "The selected template is currently unavailable.",
  changed: "Recipient eligibility changed. Preview again before confirming.",
  queued: "Approved recipients were queued.",
  disabled: "Live campaign dispatch is disabled.",
  accepted: "Meta accepted one queued message. Check its delivery status.",
  uncertain: "Meta did not confirm the outcome. Check provider records before resending.",
  empty: "No queued messages remain.",
  cancelled: "The recipient was no longer eligible.",
  failed: "The provider did not accept the message.",
  "sender-unverified": "The configured sender could not be verified.",
  "database-error": "The queue could not be updated.",
  error: "The campaign could not be queued.",
};

export default async function Campaigns({ searchParams }) {
  if (ceyteqTestProfile() || sharedWarunaProfile() || !crmEnabled()) notFound();
  const db = await getOnlineOffice();
  if (!db) redirect("/admin");
  const options = [6, 7, 8, 9, 10, 11];
  const params = await searchParams;
  const grade = options.find((value) => String(value) === params.grade);
  const config = cloudConfig();
  const [templates, recipientCount, jobs] = await Promise.all([
    registrationTemplates(config),
    grade ? db.rpc("waruna_crm_campaign_preview", { p_grade: grade }) : null,
    db.from("waruna_crm_campaigns").select("id,grade,template_name,language,created_at,scheduled_at,state").order("created_at",{ ascending: false }).limit(20),
  ]);
  const delivery = jobs.data?.length
    ? await db.rpc("waruna_crm_campaign_delivery",{ p_campaign_ids:jobs.data.map((job) => job.id) }) : null;
  const counts = Object.groupBy(delivery?.data ?? [],(row) => row.campaign_id);
  return <section className="container admin-wrap">
    <ClassesNav active="whatsapp" />
    <Link href="/admin/whatsapp-crm">Back to WhatsApp CRM</Link>
    <h2>Registration campaigns</h2>
    {typeof params.state === "string" && Object.hasOwn(messages,params.state) && <p role="status">{messages[params.state]}</p>}
    <section className="card">
      <h3>Preview recipients</h3>
      <form action={path} className="lead-form">
        <label>Online grade <select name="grade" required defaultValue={grade ?? ""}>
          <option value="">Choose grade</option>{options.map((option) => <option key={option}>{option}</option>)}
        </select></label>
        <button className="button">Preview</button>
      </form>
      {recipientCount?.error ? <p role="alert">Eligibility check failed.</p> : grade && <p>{recipientCount.data?.count ?? 0} eligible unique WhatsApp recipients for Grade {grade}.</p>}
      {config?.registrationCampaigns && config.sending && grade && recipientCount?.data?.count > 0 &&
        recipientCount.data.count <= 300 && !!templates?.length &&
        <ApprovalForm grade={grade} fingerprint={recipientCount.data.fingerprint} request={randomUUID()} templates={templates.map((template) => ({ ...template,digest:templateDigest(template) }))} />}
      {templates?.length ? <details><summary>Preview approved templates</summary>
        {templates.map((template) => <article key={template.id} className="card">
          <h4>{template.name} · {template.language}</h4>
          {template.components.filter((component) => component.text).map((component) =>
            <p key={component.type} style={{ whiteSpace:"pre-wrap",overflowWrap:"anywhere" }}>{component.text}</p>)}
        </article>)}
      </details> : <p>No allowlisted approved Waruna registration templates are available.</p>}
    </section>
    <section className="card">
      <h3>Dispatch</h3>
      {!config?.registrationCampaigns && <p>Registration campaign dispatch is disabled.</p>}
      <p>Process the oldest eligible queued message. Delivery outcomes appear in the recipient’s conversation.</p>
      <form action={processQueue} className="lead-form">
        <label><input name="approve" type="checkbox" required /> Process one live message</label>
        <button className="button" disabled={!config?.registrationCampaigns}>Process next message</button>
      </form>
      {jobs.error ? <p role="alert">Campaign history unavailable.</p> : <ul>{jobs.data.map((job) =>
        <li key={job.id}>Grade {job.grade} · {job.template_name} · {job.language} · {job.state}
          {" · "}{new Intl.DateTimeFormat("en-LK",{ dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Colombo" }).format(new Date(job.scheduled_at))}
          {delivery?.error && <p role="alert">Delivery counts unavailable.</p>}
          {!!counts[job.id]?.length && <p>{counts[job.id].map((row) =>
            row.status+" "+row.total+(row.last_provider_code ? " (Meta "+row.last_provider_code+")" : "")
          ).join(" · ")}</p>}
          {job.state !== "cancelled" && <form action={setCampaignState}>
            <input type="hidden" name="campaign" value={job.id} />
            <input type="hidden" name="state" value={job.state === "paused" ? "approved" : "paused"} />
            <button className="button">{job.state === "paused" ? "Resume campaign" : "Pause campaign"}</button>
          </form>}
          <form action={cancelCampaign}>
            <input type="hidden" name="campaign" value={job.id} />
            <button className="button" disabled={job.state==="cancelled"}>Cancel queued messages</button>
          </form>
        </li>)}</ul>}
    </section>
  </section>;
}
