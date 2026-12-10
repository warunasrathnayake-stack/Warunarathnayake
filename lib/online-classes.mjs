export const campaignYear = 2027;
export const grades = /** @type {const} */ ([6, 7, 8, 9, 10, 11]);
export const registrationStatuses = /** @type {const} */ (["received", "contacted", "confirmed", "cancelled"]);

/** @typedef {{grade: number, group: number | null, day: string, weekday: number, start: string, end: string}} OnlineClass */

/** @type {OnlineClass[]} */
export const onlineClasses = [
  { grade: 6, group: null, day: "සෙනසුරාදා", weekday: 6, start: "19:00", end: "20:30" },
  { grade: 7, group: null, day: "ඉරිදා", weekday: 0, start: "19:00", end: "21:00" },
  { grade: 8, group: null, day: "සඳුදා", weekday: 1, start: "19:30", end: "21:30" },
  { grade: 9, group: null, day: "අඟහරුවාදා", weekday: 2, start: "19:30", end: "21:30" },
  { grade: 10, group: 1, day: "බ්‍රහස්පතින්දා", weekday: 4, start: "20:00", end: "22:30" },
  { grade: 10, group: 2, day: "ඉරිදා", weekday: 0, start: "21:00", end: "23:00" },
  { grade: 11, group: 1, day: "බදාදා", weekday: 3, start: "20:00", end: "22:30" },
  { grade: 11, group: 2, day: "සිකුරාදා", weekday: 5, start: "20:00", end: "22:30" },
];

/** @param {OnlineClass} slot */
export function classLabel(slot) {
  return slot.grade + " ශ්‍රේණිය" + (slot.group ? " · කණ්ඩායම " + slot.group : "");
}

/** @param {OnlineClass} slot */
export function timetableLabel(slot) {
  /** @param {string} value */
  const time = (value) => (Number(value.slice(0, 2)) - 12) + ":" + value.slice(3);
  return slot.day + " · ප.ව. " + time(slot.start) + "–" + time(slot.end);
}

export const registrationFields = /** @type {const} */ ([
  { key: "student_name", label: "ශිෂ්‍යයාගේ නම", englishLabel: "Name", min: 2, max: 120 },
  { key: "address", label: "නගරය හෝ ප්‍රදේශය", englishLabel: "City", min: 2, max: 100 },
  { key: "school", label: "පාසලේ නම", englishLabel: "School", min: 2, max: 160 },
  { key: "guardian_name", label: "දෙමාපිය හෝ භාරකරුගේ නම", englishLabel: "Parent / Guardian Name", min: 2, max: 120 },
  { key: "guardian_phone", label: "දෙමාපිය හෝ භාරකරුගේ WhatsApp අංකය", englishLabel: "Parent / Guardian WhatsApp Number", phone: "mobile" },
  { key: "secondary_phone", label: "දෙවැනි දුරකථන අංකය (තිබේ නම්)", englishLabel: "Secondary Phone Number (Optional)", phone: "any", optional: true },
]);

/** @param {string} value */
export function normalizeSriLankanPhone(value, mobileOnly = false) {
  const compact = value.replace(/[\s()-]/g, "");
  const national = compact.replace(/^(?:\+94|0094|94|0)/, "");
  const mobile = /^7[0-9]{8}$/.test(national);
  const landline = /^(?:11|21|23|24|25|26|27|31|32|33|34|35|36|37|38|41|45|47|51|52|54|55|57|63|65|66|67|81|91)[0-9]{7}$/.test(national);
  return mobile || (!mobileOnly && landline) ? "+94" + national : null;
}

/** @param {Record<string, unknown>} input */
export function validateRegistration(input) {
  /** @type {Record<string, string>} */
  const errors = {};
  const slot = onlineClasses.find((item) => item.grade === input.grade && item.group === input.group);
  if (!slot) errors.group = "කරුණාකර නිවැරදි ශ්‍රේණිය සහ කණ්ඩායම තෝරන්න.";
  /** @type {Record<string, string | null>} */
  const values = {};
  for (const field of registrationFields) {
    const fieldValue = input[field.key];
    const raw = typeof fieldValue === "string" ? fieldValue.normalize("NFC").trim() : "";
    if ("phone" in field) {
      const optional = "optional" in field && field.optional;
      values[field.key] = normalizeSriLankanPhone(raw, field.phone === "mobile");
      if ((!optional || raw) && !values[field.key]) errors[field.key] = "වලංගු ශ්‍රී ලාංකික දුරකථන අංකයක් ඇතුළත් කරන්න.";
    } else {
      const value = raw.replace(/\s+/g, " ");
      values[field.key] = value;
      if (value.length < field.min || value.length > field.max || /[\u0000-\u001f\u007f]/.test(value)) {
        errors[field.key] = "කරුණාකර " + field.label + " නිවැරදිව ඇතුළත් කරන්න.";
      }
    }
  }
  if (input.consent !== true) errors.consent = "ලියාපදිංචිය සඳහා දෙමාපිය හෝ භාරකරුගේ කැමැත්ත අවශ්‍යයි.";
  return { errors, slot, values };
}

/** @param {unknown} value */
export function validInvite(value) {
  return typeof value === "string" && /^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]{20,32}$/.test(value);
}

/** @param {unknown} value */
export function validRegistrationCode(value) {
  return typeof value === "string" && value !== "SOCR100" && /^SOCR[1-9][0-9]{2,}$/.test(value);
}
