"use client";

import { useState } from "react";
import { words } from "../lib/locale";
import { grades, venues } from "../lib/content";

export default function LeadForm({ language, grade, venue, source }) {
  const t = words[language];
  const [status, setStatus] = useState("idle");
  async function submit(event) {
    event.preventDefault();
    setStatus("sending");
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    try {
      const response = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      if (!response.ok) {
        setStatus(response.status === 400 ? "invalid" : "error");
        return;
      }
      form.reset();
      setStatus("success");
    } catch {
      setStatus("error");
    }
  }

  return (
    <form id="enquiry" className="glass form-card lead-form" onSubmit={submit}>
      <h2>{t.leadTitle}</h2>
      <p className="form-sub">{t.science} · 6–11</p>
      <div className="field-group">
        <label className="field">{t.guardian}<input name="guardian" autoComplete="name" required maxLength={100} /></label>
        <label className="field">{t.phone}<input name="phone" type="tel" autoComplete="tel" required maxLength={22} /></label>
        <div className="form-row">
          <label className="field">{t.grade}<select name="grade" defaultValue={grades.includes(Number(grade)) ? String(grade) : ""} required><option value="">{t.choose}</option>{grades.map(g => <option key={g} value={g}>{language === "si" ? g + " " + t.grade : t.grade + " " + g}</option>)}</select></label>
          <label className="field">{t.location}<select name="venue" defaultValue={venues.some(v => v.id === venue) ? venue : ""} required><option value="">{t.choose}</option>{venues.map(v => <option key={v.id} value={v.id}>{language === "si" ? v.name + " – " + v.town : v.english}</option>)}</select></label>
        </div>
        <input name="source" type="hidden" value={source === "facebook" ? "facebook" : "website"} />
        <label hidden>Website<input name="website" autoComplete="off" tabIndex={-1} /></label>
        <label className="consent"><input name="consent" type="checkbox" required /> {t.leadConsent}</label>
        <button className="btn" disabled={status === "sending"}>{status === "sending" ? t.sending : t.leadSubmit}</button>
        <div className="status" role="status">
          {status === "success" && <p className="success">{t.leadSuccess}</p>}
          {status === "invalid" && <p className="error">{t.leadInvalid}</p>}
          {status === "error" && <p className="error">{t.leadError} <a href="tel:+94719540250">071 954 0250</a>.</p>}
        </div>
      </div>
    </form>
  );
}
