"use client";

import { useEffect, useState } from "react";
import { enqueueCampaign } from "../messaging-actions";

export default function ApprovalForm({ grade, fingerprint, request, templates }) {
  const [templateId,setTemplateId] = useState("");
  const [file,setFile] = useState(null);
  const [preview,setPreview] = useState(null);
  const selected = templates.find((template) => template.id === templateId);
  const image = selected?.components.some((component) => component.type === "HEADER" && component.format === "IMAGE");
  useEffect(() => {
    if (!file || !image) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  },[file,image]);
  return <form action={enqueueCampaign} className="lead-form">
    <input type="hidden" name="grade" value={grade} />
    <input type="hidden" name="fingerprint" value={fingerprint} />
    <input type="hidden" name="request" value={request} />
    <input type="hidden" name="templateDigest" value={selected?.digest ?? ""} />
    <label>Approved template <select name="template" required value={templateId}
      onChange={(event) => { setTemplateId(event.target.value); setFile(null); }}>
      <option value="">Choose template</option>
      {templates.map((template) => <option key={template.id} value={template.id}>
        {template.name} · {template.language}
      </option>)}
    </select></label>
    {selected && <section>
      <h4>Caption preview</h4>
      {selected.components.filter((component) => component.text).map((component) =>
        <p key={component.type} style={{ whiteSpace:"pre-wrap",overflowWrap:"anywhere" }}>{component.text}</p>)}
      {selected.components.find((component) => component.type === "BUTTONS")?.buttons.map((button,index) =>
        <p key={index}>{button.text}{button.url ? " · "+button.url : ""}</p>)}
    </section>}
    {image && <label>Template header image (JPEG or PNG, up to 768 KB)
      <input key={templateId} type="file" name="headerImage" required accept="image/jpeg,image/png"
        onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
    </label>}
    {preview && <img src={preview} alt="Preview of campaign header image" style={{ maxWidth:"100%",maxHeight:"240px",objectFit:"contain" }} />}
    <label>Schedule for Sri Lanka time <input type="datetime-local" name="scheduled" /></label>
    <label><input name="approve" type="checkbox" required /> I approve this template, image and recipient list. Meta charges may apply.</label>
    <button className="button" disabled={!selected}>Approve and queue campaign</button>
  </form>;
}
