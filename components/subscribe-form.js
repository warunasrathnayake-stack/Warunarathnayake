"use client";

import { useState } from "react";
import { words } from "../lib/locale";

export default function SubscribeForm({ language }) {
  const t = words[language];
  const [status, setStatus] = useState("idle");

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    setStatus("sending");
    try {
      const response = await fetch("/api/subscribers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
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
    <form className="glass form-card lead-form" id="subscribe" onSubmit={submit}>
      <h2>{t.updates}</h2>
      <div className="field-group">
        <label className="field">{t.email}<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
        <label hidden>Website<input name="website" autoComplete="off" tabIndex={-1} /></label>
        <label className="consent"><input name="consent" type="checkbox" required /> {t.subConsent}</label>
        <button className="btn" disabled={status === "sending"}>{status === "sending" ? t.sending : t.subscribe}</button>
        <div className="status" role="status">
          {status === "success" && <p className="success">{t.subSuccess}</p>}
          {status === "invalid" && <p className="error">{t.subInvalid}</p>}
          {status === "error" && <p className="error">{t.subError}</p>}
        </div>
      </div>
    </form>
  );
}
