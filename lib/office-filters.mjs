import { grades } from "./online-classes.mjs";

export function registrationFilters({ q, grade, page, from, to }) {
  const search = typeof q === "string" ? q.slice(0, 80).normalize("NFC")
    .replace(/[^\p{L}\p{M}\p{N} ]/gu, "").trim() : "";
  return {
    q: search,
    grade: grades.find((value) => String(value) === grade),
    page: typeof page === "string" && /^\d{1,5}$/.test(page) ? Math.max(1, Number(page)) : 1,
    from: validDate(from),
    to: validDate(to),
  };
}

function validDate(value) {
  if (typeof value !== "string" || !/^[12]\d{3}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value) ? value : undefined;
}

export function registrationSearchTerm(search) {
  return /^(?:0|94)\d+$/.test(search) ? search.replace(/^(?:0|94)/, "") : search;
}

export function applyRegistrationDates(query, column, { from, to }) {
  if (from) query = query.gte(column, from + "T00:00:00+05:30");
  if (to) {
    const end = new Date(to + "T00:00:00+05:30");
    end.setUTCHours(end.getUTCHours() + 24);
    query = query.lt(column, end.toISOString());
  }
  return query;
}

export function registrationQueryParams(filters) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value && (key !== "page" || value > 1)) params.set(key, String(value));
  }
  return params.toString();
}
