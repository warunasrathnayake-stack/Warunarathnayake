import { csvCell, getOnlineOffice, onlineFilters, onlineRegistrationEnabled, queryOnlineRegistrations, registrationColumns } from "../../../../../lib/online-office";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const columns = registrationColumns.split(",");
const limit = 500;

export async function GET(request) {
  if (!onlineRegistrationEnabled()) return new Response("Online registration is unavailable.", { status: 503, headers });
  const supabase = await getOnlineOffice();
  if (!supabase) return new Response("Office sign-in is required.", { status: 403, headers });
  const filters = onlineFilters(Object.fromEntries(new URL(request.url).searchParams));
  const cutoff = new Date().toISOString();
  const nextBatch = (cursor) => {
    const query = queryOnlineRegistrations(supabase, filters).lte("created_at", cutoff).order("id").limit(limit);
    return cursor ? query.gt("id", cursor) : query;
  };
  const first = await nextBatch(null);
  if (first.error) return new Response("Export unavailable.", { status: 503, headers });

  const encoder = new TextEncoder();
  let batch = first.data;
  const stream = new ReadableStream({
    start(controller) { controller.enqueue(encoder.encode("\uFEFF" + columns.map(csvCell).join(",") + "\r\n")); },
    async pull(controller) {
      if (!batch.length) {
        controller.close();
        return;
      }
      controller.enqueue(encoder.encode(batch.map((row) => columns.map((column) => csvCell(row[column])).join(",")).join("\r\n") + "\r\n"));
      if (batch.length < limit) {
        controller.close();
        return;
      }
      const result = await nextBatch(batch.at(-1).id);
      if (result.error) controller.error(new Error("Export interrupted."));
      else batch = result.data;
    },
  });

  return new Response(stream, {
    headers: { ...headers, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="waruna-online-registrations-2027.csv"' },
  });
}
