"use client";

import { useEffect, useState } from "react";

export default function OfficeSetup() {
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [status, setStatus] = useState("loading");

  useEffect(() => {
    const value = new URLSearchParams(location.hash.slice(1)).get("setup");
    if (value && /^[a-f0-9]{64}$/.test(value)) {
      setToken(value);
      setStatus("ready");
      history.replaceState(null, "", location.pathname);
    } else {
      setStatus("missing");
    }
  }, []);

  function generate() {
    const bytes = crypto.getRandomValues(new Uint8Array(24));
    setPassword("Aa7!" + btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_"));
    setShow(true);
  }

  async function submit(event) {
    event.preventDefault();
    if (status === "saving") return;
    setStatus("saving");
    try {
      const response = await fetch("/api/office-setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      if (response.status === 403) {
        setStatus("expired");
        return;
      }
      if (response.status !== 201) throw new Error("Setup failed");
      setPassword("");
      setToken("");
      setStatus("done");
    } catch {
      setStatus("error");
    }
  }

  return (
    <section className="container admin-wrap section">
      <div className="glass form-card office-setup" style={{ maxWidth: 560, margin: "auto" }}>
        <h1>Set your office password</h1>
        <p className="form-sub">{status === "loading" ? "Checking setup link…" : null}</p>
        {status === "loading" && <p>Checking setup link…</p>}
        {["missing", "expired"].includes(status) && <p role="status" className="status error">Open your original, unused setup link. If you already set a password, sign in.</p>}
        {status === "done" && <p role="status" className="status success">Password saved. You can now sign in with your office username.</p>}
        {["ready", "saving", "error"].includes(status) && <form className="field-group" onSubmit={submit}>
          <label className="field">New password
            <input type={show ? "text" : "password"} name="password" autoComplete="new-password" minLength={14} maxLength={72}
              required value={password} onChange={event => setPassword(event.target.value)} />
          </label>
          <div className="actions" style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <button type="button" className="btn btn-ghost" onClick={generate} disabled={status === "saving"}>Generate strong password</button>
            <button type="button" className="btn btn-ghost" onClick={() => setShow(!show)}>{show ? "Hide" : "Show"}</button>
          </div>
          <p className="muted">Save this password in your password manager before continuing.</p>
          <button className="btn" disabled={status === "saving"}>{status === "saving" ? "Saving…" : "Set password"}</button>
          {status === "error" && <p role="alert" className="error">Password setup could not be completed. Try again or sign in if you already saved it.</p>}
        </form>}
        {status !== "loading" && <p><a className="text-link" href="/admin">Go to office sign-in</a></p>}
      </div>
    </section>
  );
}
