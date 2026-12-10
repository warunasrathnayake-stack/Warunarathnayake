import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getOnlineOffice } from "../../../../../lib/online-office";
import { ceyteqTestPhone, ceyteqTestProfile, crmEnabled, sharedWarunaProfile, whatsappConfig } from "../../../../../lib/whatsapp-config";
import { businessPhone, cloudConfig, diagnostics } from "../../../../../lib/whatsapp-cloud.mjs";
import { checkConnection } from "../messaging-actions";
import ClassesNav from "../../classes-nav";

export const dynamic = "force-dynamic";
const timestamp = new Intl.DateTimeFormat("en-LK", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Colombo" });
const showDate = (value) => value ? timestamp.format(new Date(value)) : "No event recorded";

export default async function WhatsAppSettings({ searchParams }) {
  if (!crmEnabled()) notFound();
  const office = await getOnlineOffice();
  if (!office) redirect("/admin");
  const config = cloudConfig();
  const temporary = ceyteqTestProfile();
  const shared = sharedWarunaProfile();
  const callback = whatsappConfig();
  const { check } = await searchParams;
  const [incoming, outgoing, status, testLead, lastSuccess] = await Promise.all([
    office.from("waruna_crm_messages").select("received_at").order("received_at",{ ascending: false }).limit(1).maybeSingle(),
    office.from("waruna_crm_outbox").select("updated_at,status").not("provider_id","is",null).order("updated_at",{ ascending:false }).limit(1).maybeSingle(),
    config ? diagnostics(config) : null,
    config?.testRecipient ? office.from("waruna_crm_leads").select("id,contact:waruna_crm_contacts!inner(id)")
      .eq("contact.phone",config.testRecipient).limit(1).maybeSingle() : null,
    office.from("waruna_crm_connection_checks").select("checked_at").eq("phone_verified",true).order("checked_at",{ ascending:false }).limit(1).maybeSingle(),
  ]);
  const verified = status?.phone.verified && status.phone.matches && status.linked;
  return <section className="container admin-wrap">
    <ClassesNav active="whatsapp" />
    <Link href="/admin/whatsapp-crm">Back to WhatsApp CRM</Link>
    <h2>Connect WhatsApp Business</h2>
    <section className="card">
      <dl>
        {(temporary || shared) && <><dt>{shared ? "Approved shared sender" : "CEYTEQ test sender"}</dt><dd>{ceyteqTestPhone}</dd></>}
        <dt>Waruna production number</dt><dd>{businessPhone}</dd>
        <dt>Meta returned number</dt><dd>{status?.phone.phone ?? "Unverified"}</dd>
        <dt>Display name</dt><dd>{status?.phone.verifiedName ?? "Unverified"}</dd>
        <dt>WhatsApp Business Account</dt><dd>{status?.accountStatus ?? "Unverified"}</dd>
        <dt>Business verification</dt><dd>{status?.portfolioVerification ?? "Unverified"}</dd>
        <dt>Number verification</dt><dd>{verified ? "Verified and attached to the configured WABA" : "Unverified for this deployment"}</dd>
        <dt>Graph API access</dt><dd>{status?.phone.reachable ? "Verified at " + showDate(new Date()) : "Unverified"}</dd>
        <dt>Configured WABA ID</dt><dd>{status?.linked ? config.accountId : "Unverified"}</dd>
        <dt>Configured Phone Number ID</dt><dd>{status?.phone.matches ? config.phoneId : "Unverified"}</dd>
        <dt>Token management permission</dt><dd>{status?.permissions?.whatsapp_business_management ?? "Unverified"}</dd>
        <dt>Token messaging permission</dt><dd>{status?.permissions?.whatsapp_business_messaging ?? "Unverified"}</dd>
        <dt>App subscription</dt><dd>{status?.subscribed === true ? "App found on WABA" : status?.subscribed === false ? "Configured app absent from WABA subscriptions" : "Unverified"}</dd>
        <dt>Webhook settings</dt><dd>{callback.appSecret && callback.verifyToken ? "Credentials present" : "Credentials pending"}</dd>
        <dt>Last successful saved connection check</dt><dd>{lastSuccess.error ? "Unavailable" : showDate(lastSuccess.data?.checked_at)}</dd>
        <dt>Last signed inbound capture</dt><dd>{incoming.error ? "Unavailable" : showDate(incoming.data?.received_at)}</dd>
        <dt>Last provider acknowledgement update</dt><dd>{outgoing.error ? "Unavailable" : showDate(outgoing.data?.updated_at)} {outgoing.data?.status ?? ""}</dd>
      </dl>
      {!!(status?.phone.code || status?.accountCode) && <p>Graph error code {status.phone.code ?? status.accountCode}</p>}
      {check === "unavailable" && <p role="alert">The check could not be saved.</p>}
      <form action={checkConnection}><button className="button">Check and record connection</button></form>
    </section>
    <section className="card">
      <h3>Incoming and outgoing tests</h3>
      <p>Send a message from your authorized test phone to the Meta test sender, then refresh and check the latest capture. Open that conversation and explicitly send a reply to test outbound delivery.</p>
      {testLead?.data && <Link href={"/admin/whatsapp-crm/" + testLead.data.id}>Open authorized test conversation</Link>}
      <p>{config?.sending ? "Dispatch is enabled for this environment." : "Dispatch is disabled."}</p>
    </section>
    {(!verified || status?.subscribed !== true) && <section className="card">
      <h3>Owner action required</h3>
      <p>Open the {temporary ? "CEYTEQ" : "Waruna"} portfolio in WhatsApp Manager. Find the number under Phone numbers, then check the app and its number ID under API Setup. Use the option to connect an existing WhatsApp Business app only if Meta offers it.</p>
      <p><a href="https://business.facebook.com/wa/manage/" target="_blank" rel="noreferrer">WhatsApp Manager</a> · <a href="https://developers.facebook.com/apps/" target="_blank" rel="noreferrer">Meta Apps</a></p>
    </section>}
  </section>;
}
