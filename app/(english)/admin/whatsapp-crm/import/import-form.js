"use client";

import { useState } from "react";
import { classTypes, contactImportRow, importLimit, worksheetClassType } from "../../../../../lib/crm-contacts.mjs";
import { importContacts } from "../actions";

const emptyMapping = { phone: "", display_name: "", grade: "" };
const minimumFileSize = 1;
const maximumFileSize = 1024 * 1024;

const mappingHints = {
  phone: /^(?:phone|phone number|telephone|telephone number|contact number|whatsapp|guardian phone|දුරකථන අංකය)$/i,
  display_name: /^(?:name|guardian name|parent name|contact name|නම)$/i,
  grade: /^(?:grade|class grade|ශ්‍රේණිය)$/i,
};

export default function ImportForm() {
  const [sheets, setSheets] = useState([]);
  const [selection, setSelection] = useState(null);
  const [mapping, setMapping] = useState(emptyMapping);
  const [classType, setClassType] = useState("unknown");
  const [preview, setPreview] = useState(null);
  const [approved, setApproved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const headers = selection?.data?.[0] ?? [];

  function selectSheet(sheet) {
    setSelection(sheet);
    setClassType(worksheetClassType(sheet.sheet));
    const columns = sheet.data[0] ?? [];
    setMapping(Object.fromEntries(Object.entries(mappingHints).map(([field, hint]) => {
      const index = columns.findIndex((column) => hint.test(String(column ?? "").trim()));
      return [field, index < 0 ? "" : String(index)];
    })));
    setPreview(null);
    setApproved(false);
    setError("");
    setNotice("");
  }

  async function openFile(event) {
    const file = event.target.files?.[0];
    setSelection(null);
    setSheets([]);
    setPreview(null);
    setApproved(false);
    setError("");
    setNotice("");
    if (!file) return;
    if (file.size < minimumFileSize || file.size > maximumFileSize || !/\.(csv|xlsx)$/i.test(file.name)) {
      setError("Choose a CSV or XLSX file of up to 1 MB.");
      return;
    }
    setBusy(true);
    try {
      let parsed;
      if (/\.xlsx$/i.test(file.name)) {
        const { default: readExcelFile } = await import("read-excel-file/browser");
        parsed = await readExcelFile(file);
      } else {
        const { default: Papa } = await import("papaparse");
        const { data, errors } = Papa.parse(await file.text(), { delimiter: ",", skipEmptyLines: "greedy" });
        if (errors.length) throw new Error("Invalid CSV");
        parsed = [{ sheet: "CSV", data }];
      }
      if (!parsed.length || !parsed.some((sheet) => sheet.data.length > 1)) throw new Error("No data");
      setSheets(parsed);
      selectSheet(parsed.find((sheet) => sheet.data.length > 1));
    } catch {
      setError("This file could not be read. Check that the first row contains column headers and that the file has contact rows.");
    } finally {
      setBusy(false);
    }
  }

  function prepare(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    setApproved(false);
    setPreview(null);
    if (selection.data.length - 1 > importLimit || headers.length > 100) {
      setError("Choose a sheet with up to 300 contact rows and 100 columns.");
      return;
    }
    const entries = selection.data.slice(1).map((row, index) => ({
      index: index + 2,
      ...contactImportRow(row[mapping.phone], row[mapping.display_name], row[mapping.grade], classType),
    }));
    const seen = new Set();
    for (const entry of entries) {
      if (!entry.record) continue;
      const { phone, grade, class_type } = entry.record;
      const key = JSON.stringify([phone, grade, class_type]);
      entry.duplicate = seen.has(key);
      seen.add(key);
    }
    setPreview(entries);
  }

  async function confirm() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const records = preview.filter((entry) => entry.record && !entry.duplicate).map((entry) => entry.record);
      const result = await importContacts(records);
      if (result.error) setError(result.error);
      else {
        const skipped = records.length - result.added;
        setNotice(result.added + " class leads added. " + skipped + " existing class leads skipped.");
        setPreview(null);
        setApproved(false);
      }
    } catch {
      setError("The import response was unavailable. Check the import history before retrying.");
    } finally {
      setBusy(false);
    }
  }

  const validRows = preview?.filter((entry) => entry.record && !entry.duplicate).length ?? 0;
  return <section className="card">
    <label>Choose contacts file <input type="file" accept=".csv,.xlsx" onChange={openFile} disabled={busy} /></label>
    <p>Use the first row for column headings. Import creates leads without marketing consent, and skips existing grade and class associations.</p>
    {!!selection && <form onSubmit={prepare} className="lead-form">
      <div className="form-row">
        <label>Worksheet <select value={selection.sheet} onChange={(event) => selectSheet(sheets.find((sheet) => sheet.sheet === event.target.value))} disabled={busy}>
          {sheets.map(({ sheet }) => <option key={sheet}>{sheet}</option>)}
        </select></label>
        {Object.entries({ phone: "Phone column", display_name: "Name column", grade: "Grade column" }).map(([field, label]) => (
          <label key={field}>{label} <select value={mapping[field]} required={field === "phone"} disabled={busy}
            onChange={(event) => { setMapping({ ...mapping, [field]: event.target.value }); setPreview(null); }}>
            <option value="">{field === "phone" ? "Choose column" : "Skip"}</option>
            {headers.map((header, index) => <option key={index} value={String(index)}>{String(header ?? "Column " + (index + 1)).slice(0, 80)}</option>)}
          </select></label>
        ))}
        <label>Class type <select value={classType} disabled={busy} onChange={(event) => { setClassType(event.target.value); setPreview(null); }}>
          {Object.entries(classTypes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
      </div>
      <button type="submit" className="button" disabled={busy}>Preview rows</button>
    </form>}
    {preview && <>
      <h3>Import preview</h3>
      <p>{validRows} valid unique class leads. {preview.length - validRows} invalid or duplicate rows will be skipped.</p>
      <div className="admin-columns"><table>
        <thead><tr>{["Row", "Contact", "Local number", "Grade", "Validation"].map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>{preview.map(({ index, record, error: rowError, duplicate }) => (
          <tr key={index}>
            <td>{index}</td><td>{record?.display_name || "—"}</td><td>{record ? "0" + record.phone.slice(3) : "—"}</td>
            <td>{record?.grade ?? "—"}</td><td>{rowError || (duplicate ? "Duplicate row" : "Ready")}</td>
          </tr>
        ))}</tbody>
      </table></div>
      {validRows > 0 && <div className="lead-form">
        <label><input type="checkbox" checked={approved} onChange={(event) => setApproved(event.target.checked)} disabled={busy} /> I reviewed these rows and excluded test contacts.</label>
        <button type="button" className="button" disabled={busy || !approved} onClick={confirm}>Confirm import</button>
      </div>}
    </>}
    {busy && <p role="status">Processing contacts…</p>}
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
