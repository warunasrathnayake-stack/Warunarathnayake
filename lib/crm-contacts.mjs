export const classTypes = { unknown: "Unknown", online: "Online Class", physical: "Physical Class", general: "General Class" };
export const leadStatuses = {
  new: "New Enquiry", contacted: "Contacted", interested: "Interested",
  pending: "Registration Pending", registered: "Registered", follow_up: "Follow-up Required",
  declined: "Not Interested", invalid: "Invalid Number", opted_out: "Opted Out", archived: "Archived",
};

export function normalizeSriLankanPhone(value) {
  if (typeof value !== "string" || value.length > 35 || !/^[+0-9()\s-]+$/.test(value)) return null;
  const compact = value.replace(/[()\s-]/g, "");
  const local = compact.match(/^(?:\+94|0094|94|0)([1-9]\d{8})$/);
  return local ? "+94" + local[1] : null;
}


export const importLimit = 300;

export function contactImportRow(phoneValue, nameValue, gradeValue, classType) {
  const cellPhone = String(phoneValue ?? "").trim();
  const phone = normalizeSriLankanPhone(cellPhone)
    ?? (/^[1-9]\d{8}$/.test(cellPhone) ? normalizeSriLankanPhone("0" + cellPhone) : null);
  const gradeText = String(gradeValue ?? "").trim();
  const grade = /^(?:grade\s*)?(6|7|8|9|10|11)(?:\s*ශ්‍රේණිය)?$/i.exec(gradeText);
  if (!phone) return { error: "Invalid Sri Lankan telephone number" };
  if (gradeText && !grade) return { error: "Grade must be 6–11 or blank" };
  if (!Object.hasOwn(classTypes, classType)) return { error: "Invalid class type" };
  if (nameValue !== null && typeof nameValue === "object") return { error: "Name must be text" };
  const name = String(nameValue ?? "").trim();
  if (name.length > 120 || name.includes("\0")) return { error: "Invalid contact name" };
  return { record: { phone, display_name: name || null, grade: grade ? Number(grade[1]) : null, class_type: classType } };
}

export function worksheetClassType(name) {
  const label = name.toLowerCase().replace(/\s+/g, " ").trim();
  if (/^online class(?:es)?$/.test(label)) return "online";
  if (/^physical class(?:es)?$/.test(label)) return "physical";
  if (/^general class(?:es)?$/.test(label)) return "general";
  return "unknown";
}
