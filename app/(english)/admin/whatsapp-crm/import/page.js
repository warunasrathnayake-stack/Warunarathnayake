import { reviewMode } from "../../../../../lib/crm-review-mode.mjs";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getOnlineOffice } from "../../../../../lib/online-office";
import { ceyteqTestProfile, crmEnabled } from "../../../../../lib/whatsapp-config";
import ClassesNav from "../../classes-nav";
import ImportForm from "./import-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Import WhatsApp contacts", robots: { index: false, follow: false } };

export default async function CrmImport() {
  if (ceyteqTestProfile() || !crmEnabled()) notFound();
  const client = await getOnlineOffice();
  if (!client) redirect("/admin");
  const { data: history, error } = await client.from("waruna_crm_imports")
    .select("id,rows_submitted,leads_added,created_at").order("created_at", { ascending: false }).limit(20);
  const timestamp = new Intl.DateTimeFormat("en-LK", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Colombo" });
  return <section className="container admin-wrap">
    <ClassesNav active="whatsapp" />
    <Link href="/admin/whatsapp-crm">Back to WhatsApp CRM</Link>
    <h2>Import contacts</h2>
    {reviewMode() && <p>Try the <a download="waruna-crm-synthetic-contacts.csv" href={"data:text/csv;charset=utf-8,"+encodeURIComponent(
      "Name,Phone Number,Grade\r\nPreview Import Alpha,0770000901,6\r\nPreview Import Beta,0770000902,8\r\n"
    )}>synthetic CSV sample</a>. Use the preview number range and names beginning with Preview.</p>}
    <ImportForm />
    <section className="card">
      <h3>Recent imports</h3>
      {error ? <p role="alert">Import history could not be loaded.</p> : !history.length ? <p>No imports yet.</p> : (
        <div className="admin-columns"><table>
          <thead><tr><th scope="col">Sri Lanka time</th><th scope="col">Rows submitted</th><th scope="col">Leads added</th></tr></thead>
          <tbody>{history.map((entry) => <tr key={entry.id}>
            <td>{timestamp.format(new Date(entry.created_at))}</td><td>{entry.rows_submitted}</td><td>{entry.leads_added}</td>
          </tr>)}</tbody>
        </table></div>
      )}
    </section>
  </section>;
}
