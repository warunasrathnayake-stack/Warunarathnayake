/**
 * @param {import("./online-classes.mjs").OnlineClass[]} slots
 * @param {string | undefined} [rawDates]
 * @param {string | undefined} [rawUrl]
 */
export function getCalendarOptions(slots, rawDates, rawUrl) {
  let dates;
  try { dates = JSON.parse(rawDates || "{}"); } catch { dates = {}; }
  /** @type {string | null} */
  let configuredUrl = null;
  try {
    const url = new URL(rawUrl ?? "");
    if (url.protocol === "https:" && !url.username && !url.password) configuredUrl = url.href;
  } catch {}
  return Object.fromEntries(slots.map((slot) => {
    const key = slot.grade + "-" + (slot.group ?? 0);
    const date = dates?.[key];
    const parsed = typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(date + "T00:00:00Z") : null;
    const validDate = parsed && Number.isFinite(parsed.getTime())
      && parsed.toISOString().slice(0, 10) === date && parsed.getUTCDay() === slot.weekday;
    return [key, { date: validDate ? date : null, url: configuredUrl ?? null }];
  }));
}

/**
 * @param {import("./online-classes.mjs").OnlineClass} slot
 * @param {string} date
 */
export function downloadClassCalendar(slot, date) {
  /** @param {Date} value */
  const stamp = (value) => value.toISOString().replaceAll("-", "").replaceAll(":", "").slice(0, 15) + "Z";
  /** @param {string} time */
  const utc = (time) => stamp(new Date(date + "T" + time + ":00+05:30"));
  const content = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Waruna Academy//Online Science//EN",
    "X-WR-TIMEZONE:Asia/Colombo", "BEGIN:VEVENT",
    "UID:online-" + slot.grade + "-" + (slot.group ?? 0) + "-" + date + "@waruna.ceyteq.online",
    "DTSTAMP:" + stamp(new Date()), "DTSTART:" + utc(slot.start), "DTEND:" + utc(slot.end),
    "SUMMARY:Waruna Academy Science - Grade " + slot.grade + (slot.group ? " Group " + slot.group : ""),
    "END:VEVENT", "END:VCALENDAR", "",
  ].join("\r\n");
  const url = URL.createObjectURL(new Blob([content], { type: "text/calendar;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "waruna-science.ics";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
