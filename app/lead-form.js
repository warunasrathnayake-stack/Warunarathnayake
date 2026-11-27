"use client";

import { useState } from "react";
import { grades, venues } from "../lib/content";

export default function LeadForm({ grade, venue, source }) {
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
    <form id="enquiry" className="card lead-form" onSubmit={submit}>
      <h2>පන්තියකට ලියාපදිංචි වීමට විමසන්න</h2>
      <label>මව්පිය / භාරකරුගේ නම<input name="guardian" autoComplete="name" required maxLength={100} /></label>
      <label>දුරකථන අංකය<input name="phone" type="tel" autoComplete="tel" required maxLength={22} /></label>
      <div className="form-row">
        <label>ශ්‍රේණිය<select name="grade" defaultValue={grades.includes(Number(grade)) ? String(grade) : ""} required><option value="">තෝරන්න</option>{grades.map(g => <option key={g} value={g}>{g} ශ්‍රේණිය</option>)}</select></label>
        <label>පන්ති ස්ථානය<select name="venue" defaultValue={venues.some(v => v.id === venue) ? venue : ""} required><option value="">තෝරන්න</option>{venues.map(v => <option key={v.id} value={v.id}>{v.name} – {v.town}</option>)}</select></label>
      </div>
      <input name="source" type="hidden" value={source === "facebook" ? "facebook" : "website"} />
      <label hidden>Website<input name="website" autoComplete="off" tabIndex={-1} /></label>
      <label className="consent"><input name="consent" type="checkbox" required /> පන්ති විමසීම සම්බන්ධයෙන් මා ඇමතීමට එකඟ වෙමි.</label>
      <button className="button" disabled={status === "sending"}>{status === "sending" ? "යවමින්…" : "විමසීම යවන්න"}</button>
      <div role="status">
        {status === "success" && <p className="success">ඔබේ විමසීම ලැබුණා. පන්ති විස්තර සඳහා ඔබව අමතන්නෙමු.</p>}
        {status === "invalid" && <p className="error">දුරකථන අංකය සහ අනෙකුත් විස්තර නැවත පරීක්ෂා කරන්න.</p>}
        {status === "error" && <p className="error">දැනට විමසීම යැවිය නොහැක. කරුණාකර <a href="tel:+94719540250">071 954 0250</a> අමතන්න.</p>}
      </div>
    </form>
  );
}
