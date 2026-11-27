export function formError(status) {
  return Response.json({ ok: false }, { status });
}

export async function readFormRequest(request, maxLength = 2048) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) return formError(400);

  const origin = request.headers.get("origin");
  if (origin) {
    const host = request.headers.get("host") ?? new URL(request.url).host;
    try {
      if (new URL(origin).host !== host) return formError(403);
    } catch {
      return formError(403);
    }
  }

  try {
    const body = await request.text();
    if (body.length > maxLength) return formError(413);
    const input = JSON.parse(body);
    return input && typeof input === "object" && !Array.isArray(input) ? input : formError(400);
  } catch {
    return formError(400);
  }
}
