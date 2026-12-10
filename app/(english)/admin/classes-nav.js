import { reviewMode } from "../../../lib/crm-review-mode.mjs";
import Link from "next/link";
import { crmEnabled } from "../../../lib/whatsapp-config";
import { signOut } from "./actions";

export default function ClassesNav({ active }) {
  const review = reviewMode();
  return (
    <header className="admin-classes-header">
      <div className="admin-bar">
        <h1>{review ? "Waruna CRM review" : "Classes"}</h1>
        <form action={signOut}><button className="button">Sign out</button></form>
      </div>
      <nav className="admin-class-tabs" aria-label="Classes">
        {!review && <><Link href="/admin/online-registrations" aria-current={active === "online" ? "page" : undefined}>Online Classes</Link>
        <Link href="/admin" aria-current={active === "physical" ? "page" : undefined}>Physical Classes</Link></>}
        {crmEnabled() && <Link href="/admin/whatsapp-crm" aria-current={active === "whatsapp" ? "page" : undefined}>WhatsApp CRM</Link>}
        {review && <>
          <Link href="/admin/whatsapp-crm/meta-leads">Meta Leads</Link>
          <Link href="/admin/whatsapp-crm/import">Contact Import</Link>
          <Link href="/admin/whatsapp-crm/campaigns">Campaigns</Link>
          <Link href="/admin/whatsapp-crm/reports">Reports</Link>
          <Link href="/admin/whatsapp-crm/settings">Connection Settings</Link>
        </>}
      </nav>
      {review && <p role="status">Synthetic review data. Live messaging, Meta webhooks, and campaign dispatch are disabled. Preview changes can reset.</p>}
    </header>
  );
}
