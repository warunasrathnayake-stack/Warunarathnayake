import { getOnlineOffice } from "../../../../lib/online-office";
import { crmEnabled } from "../../../../lib/whatsapp-config";

function escapeCsv(value) {
  let cell = String(value ?? "");
  if (/^\s*[=+@-]|^[\t\r\n]/.test(cell)) cell = "'" + cell;
  return '"' + cell.replaceAll('"','""') + '"';
}

export async function GET(request) {
  const db = crmEnabled() ? await getOnlineOffice() : null;
  if (!db) return new Response(null,{ status:404 });
  const grade = new URL(request.url).searchParams.get("grade");
  let query = db.from("waruna_crm_leads").select("grade,class_type,status,source,follow_up_on,contact:waruna_crm_contacts(phone,display_name,is_test)",{ count:"exact" });
  if (grade) {
    if (!/^(?:[6-9]|1[01])$/.test(grade)) return new Response(null,{ status:400 });
    query = query.eq("grade",Number(grade));
  }
  const { data, count, error } = await query.order("id").limit(1000);
  if (error) return new Response(null,{ status:503 });
  if (count > data.length) return new Response("Export exceeds 1,000 rows. Filter by grade.",{ status:413 });
  const csv = [["Name","Phone","Grade","Class type","Status","Source","Follow-up","Test contact"],...data.map((row) => [
    row.contact.display_name,row.contact.phone,row.grade,row.class_type,row.status,row.source,row.follow_up_on,row.contact.is_test,
  ])].map((row) => row.map(escapeCsv).join(",")).join("\r\n");
  return new Response("\uFEFF"+csv,{ headers:{
    "Content-Type":"text/csv; charset=utf-8",
    "Content-Disposition":"attachment; filename=waruna-crm-leads.csv",
    "Cache-Control":"private, no-store",
    "X-Content-Type-Options":"nosniff",
  } });
}
