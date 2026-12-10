import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getOnlineOffice } from "../../../../../lib/online-office";
import { metaLeadConfig, metaLeadDiagnostics } from "../../../../../lib/meta-lead-ads.mjs";
import { ceyteqTestProfile, crmEnabled } from "../../../../../lib/whatsapp-config";
import ClassesNav from "../../classes-nav";
import { acknowledge,processQueue,requeue } from "./actions";

export const dynamic = "force-dynamic";
const date = new Intl.DateTimeFormat("en-LK",{ dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Colombo" });
const notices = {
  empty:"No lead is ready to process.",
  captured:"Lead captured.",
  retry:"Meta temporarily refused the request. The queue will retry after its cooldown.",
  failed:"Meta access failed. Check the permission and provider code.",
  review:"Lead field or form verification failed. Review it in Meta.",
  requeued:"Lead requeued. Process it now or wait for the authorized worker.",
  acknowledged:"Review acknowledged.",
  disabled:"Lead Ads ingestion is disabled in this environment.",
  "database-error":"The lead queue could not be updated.",
  "review-error":"The review could not be acknowledged.",
};

export default async function MetaLeads({ searchParams }) {
  if (ceyteqTestProfile() || !crmEnabled()) notFound();
  const db = await getOnlineOffice();
  if (!db) redirect("/admin");
  const { result,audit } = await searchParams;
  const config = metaLeadConfig();
  const [events,review,evidence] = await Promise.all([
    db.from("waruna_crm_meta_lead_events").select("provider_id,page_id,form_id,status,platform,provider_code,attempts,received_at")
      .order("received_at",{ ascending:false }).limit(30),
    db.from("waruna_crm_review_signals").select("batch_key,unresolved,raised_at")
      .is("reviewed_at",null).order("raised_at",{ ascending:false }).limit(30),
    audit === "1" && config ? metaLeadDiagnostics(config) : null,
  ]);
  return <section className="container admin-wrap">
    <ClassesNav active="whatsapp" />
    <Link href="/admin/whatsapp-crm">Back to WhatsApp CRM</Link>
    <h2>Meta Lead Ads &amp; review</h2>
    {typeof result === "string" && Object.hasOwn(notices,result) && <p role="status">{notices[result]}</p>}
    <section className="card">
      <h3>Waruna Instant Forms</h3>
      <p>{config ? "Configured for Page "+config.page+" · "+config.forms.size+" allowlisted forms. Live access is confirmed by a captured test lead." : "Lead Ads ingestion disabled."}</p>
      {config && <div className="admin-pages">
        <Link href="?audit=1">Check Page token and leadgen subscription</Link>
        <form action={processQueue}><button className="button">Process next due lead</button></form>
      </div>}
      {evidence && <p role="status">
        Page token {evidence.pageMatches ? "verified for the Waruna Page" : "unverified for the Waruna Page"}.
        {" "}Leadgen subscription {evidence.subscription === true ? "verified" : evidence.subscription === false ? "not listed" : "unverified"}.
        {evidence.code ? " Graph code "+evidence.code+"." : ""}
      </p>}
      {events.error ? <p role="alert">Lead queue is unavailable.</p> : <div className="admin-columns"><table>
        <caption>Recent authorized form events</caption>
        <thead><tr>{["Received","Lead ID","Form","Source","Status","Attempts","Meta code"].map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>{events.data.map((event) => <tr key={event.provider_id}>
          <td>{date.format(new Date(event.received_at))}</td><td>{event.provider_id}</td><td>{event.form_id}</td>
          <td>{event.platform === "ig" ? "Instagram" : event.platform === "fb" ? "Facebook" : "Meta"}</td>
          <td>{event.status}{config && event.status === "failed" && <form action={requeue}>
            <input type="hidden" name="leadId" value={event.provider_id} /><button className="button">Requeue lead</button>
          </form>}</td><td>{event.attempts}</td><td>{event.provider_code ?? "—"}</td>
        </tr>)}</tbody>
      </table></div>}
    </section>
    <section className="card">
      <h3>Shared sender review</h3>
      <p>Review flagged activity in the authorized business inbox. Waruna stores only the signal time and count, without contacts, text, or media. Use that inbox to confirm the enquiry belongs to Waruna before following up.</p>
      <a href="https://business.facebook.com/latest/inbox/" target="_blank" rel="noreferrer">Open Meta Business Suite inbox</a>
      {review.error ? <p role="alert">Review status is unavailable.</p> : review.data.length === 0 ? <p>No review signals.</p> : <ul>{review.data.map((signal) =>
        <li key={signal.batch_key}>{date.format(new Date(signal.raised_at))} · {signal.unresolved} unclassified
          <form action={acknowledge}><input type="hidden" name="review" value={signal.batch_key} /><button className="button">Mark reviewed</button></form>
        </li>)}</ul>}
    </section>
  </section>;
}
