"use client";

import { useRef, useState } from "react";
import { grades, venues } from "../lib/content";
import { whatsappNumber } from "../lib/registration";
import { Mandala } from "./decor";

const steps = ["ශ්‍රේණිය", "විස්තර", "තහවුරු කිරීම"];
const fields = [
  ["studentName", "සිසුවාගේ සම්පූර්ණ නම", "text", 120, "උදා. කසුන් පෙරේරා"],
  ["studentAddress", "නිවසේ ලිපිනය", "textarea", 240, ""],
  ["studentCity", "පදිංචි ප්‍රදේශය", "text", 80, "උදා. මහනුවර"],
  ["studentPhone", "WhatsApp / දුරකථන අංකය", "tel", 22, "07X XXX XXXX"],
  ["parentPhone", "දෙමාපිය / භාරකරුගේ දුරකථන අංකය", "tel", 22, "07X XXX XXXX"],
];

export default function RegistrationForm({ initialGrade, source }) {
  const [grade, setGrade] = useState(initialGrade);
  const [step, setStep] = useState(1);
  const [classType, setClassType] = useState("root");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const requestId = useRef(null);
  const heading = useRef(null);

  function go(next) {
    setError("");
    setStep(next);
    requestAnimationFrame(() => heading.current?.focus());
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setError("");
    setBusy(true);
    requestId.current ??= crypto.randomUUID();

    try {
      const response = await fetch("/api/registrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...values, id: requestId.current, grade, source }),
      });
      if (response.status === 400) {
        setError("කරුණාකර ලිපිනය, අංක දෙක සහ එකඟතාව පරීක්ෂා කරන්න. 07X XXX XXXX හෝ +947X XXX XXXX යොදන්න.");
        return;
      }
      if (!response.ok) throw new Error("Save unavailable");
      const { reference } = await response.json();
      setReceipt({ ...values, reference });
      go(3);
    } catch {
      setError("දැනට තොරතුරු සුරැකිය නොහැක. නැවත උත්සාහ කරන්න හෝ 071 954 0250 අමතන්න.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="registration section" lang="si">
      <Mandala size={190} tone="#FFCD00" className="float-slow" style={{ top: "-46px", right: "-40px", opacity: .22 }} />
      <header className="reg-banner">
        <div><span className="tag">SCIENCE · 6–11</span><strong>වරුණ රත්නායක</strong></div>
        <a href="tel:+94719540250">071 954 0250</a>
      </header>
      <div className="registration-main">
        <h1 ref={heading} tabIndex={-1}>පන්ති ලියාපදිංචිය</h1>
        <ol className="reg-steps">
          {steps.map((title, index) => <li key={title} aria-current={step === index + 1 ? "step" : undefined}>
            <span>{index + 1}</span>{title}
          </li>)})
        </ol>

        {step === 1 && <>
          <div className="glass reg-card">
            <h2>ඔබේ ශ්‍රේණිය තෝරන්න</h2>
            <div className="reg-grades" role="group" aria-label="Grade">
              {grades.map(number => <button type="button" key={number} aria-pressed={grade === String(number)} onClick={() => {
                setGrade(String(number));
                setClassType("root");
              }}>{number} ශ්‍රේණිය</button>)}
            </div>
          </div>
          {grade && <div className="glass reg-card reg-schedule">
            <h2>{grade} ශ්‍රේණිය · පන්ති කාලසටහන</h2>
            <div className="reg-grades reg-class-types" role="group" aria-label="පන්ති වර්ගය">
              <button type="button" aria-pressed={classType === "root"} aria-controls="class-information" onClick={() => setClassType("root")}>Root Class තොරතුරු</button>
              <button type="button" aria-pressed={classType === "online"} aria-controls="class-information" onClick={() => setClassType("online")}>Online Class තොරතුරු</button>
            </div>
            <div id="class-information" className="reg-info" aria-live="polite">
              <strong>{grade} ශ්‍රේණිය · {classType === "root" ? "Root Class" : "Online Class"}</strong>
              {classType === "root" && <p>පන්ති ආයතන · {venues.map(venue => venue.name + " – " + venue.town).join(" / ")}</p>}
              <p>දිනය හා වේලාව · තහවුරු කළ පසු මෙහි පළ කෙරේ.</p>
              {classType === "online" && <p>Online පන්තියේ විස්තර සහ සම්බන්ධ වීමේ link එක පසුව දැනුම් දෙන්නෙමු.</p>}
            </div>
            <button className="btn reg-cta" type="button" onClick={() => go(2)}>ලියාපදිංචි වන්න</button>
          </div>}
          {grade && <figure className="reg-promo">
            <img src="/launch-flyer.webp" width="1450" height="816" alt="වරුණ රත්නායක සර්ගේ නව විද්‍යා පන්ති ප්‍රචාරක දැන්වීම" />
          </figure>}
        </>}

        <form className="glass reg-card registration-details" onSubmit={submit} hidden={step !== 2}>
          <div className="reg-choice"><strong>{grade} ශ්‍රේණිය</strong><button type="button" onClick={() => go(1)} disabled={busy}>ශ්‍රේණිය වෙනස් කරන්න</button></div>
          <h2>සිසුවාගේ විස්තර</h2>
          <div className="field-group">
            {fields.map(([name, label, type, maxLength, placeholder]) => <label className="field" key={name}>{label}
              {type === "textarea"
                ? <textarea name={name} rows={2} required maxLength={maxLength} placeholder={placeholder} />
                : <input name={name} type={type} required maxLength={maxLength} placeholder={placeholder} inputMode={type === "tel" ? "tel" : undefined} />}
            </label>)}
            <label hidden>Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
            <label className="consent">
              <input name="consent" type="checkbox" required />
              <span>මම දෙමාපියෙකු හෝ භාරකරුවෙකු ලෙස, මෙම තොරතුරු පන්ති ලියාපදිංචිය හා සම්බන්ධ විමසීම් සඳහා භාවිත කිරීමට එකඟ වෙමි.</span>
            </label>
            {error && <p role="alert" className="error">{error}</p>}
            <button className="btn reg-cta" disabled={busy}>{busy ? "සුරකිමින්…" : "ලියාපදිංචිය තහවුරු කරන්න"}</button>
          </div>
        </form>

        {step === 3 && receipt && <div className="glass reg-card">
          <h2>ලියාපදිංචි තොරතුරු සුරැකුණා</h2>
          <p className="form-sub">පන්තිය පිළිබඳව අප සමඟ කතා කිරීමට පහත WhatsApp බොත්තම ඔබන්න.</p>
          <dl className="reg-receipt">
            <div><dt>ශ්‍රේණිය</dt><dd>{grade} ශ්‍රේණිය</dd></div>
            {fields.map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{receipt[key]}</dd></div>)}
            <div><dt>ලියාපදිංචි අංකය</dt><dd>{receipt.reference}</dd></div>
          </dl>
          <a className="btn reg-cta whatsapp" target="_blank" rel="noopener noreferrer"
            href={"https://wa.me/" + whatsappNumber + "?text=" + encodeURIComponent("Hello, I registered for Grade " + grade + " Science. Registration reference: " + receipt.reference)}>
            WhatsApp විවෘත කරන්න
          </a>
        </div>}
      </div>
    </section>
  );
}
