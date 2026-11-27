"use client";

import { useState } from "react";

export default function SubscribeForm() {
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
    <form className="card lead-form" id="subscribe" onSubmit={submit}>
      <h2>පන්ති යාවත්කාලීන ලබාගන්න</h2>
      <label>ඊමේල් ලිපිනය<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
      <label hidden>Website<input name="website" autoComplete="off" tabIndex={-1} /></label>
      <label className="consent"><input name="consent" type="checkbox" required /> පන්ති පිළිබඳ දැනුම්දීම් ඊමේල් මඟින් ලැබීමට එකඟ වෙමි.</label>
      <button className="button" disabled={status === "sending"}>{status === "sending" ? "යවමින්…" : "Subscribe"}</button>
      <div role="status">
        {status === "success" && <p className="success">ඔබේ ඊමේල් ලිපිනය සටහන් කළා.</p>}
        {status === "invalid" && <p className="error">ඊමේල් ලිපිනය සහ එකඟතාව පරීක්ෂා කරන්න.</p>}
        {status === "error" && <p className="error">දැනට ඊමේල් ලිපිනය සටහන් කළ නොහැක.</p>}
      </div>
    </form>
  );
}
