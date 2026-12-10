"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { classLabel, grades, onlineClasses, registrationFields, timetableLabel, validRegistrationCode, validateRegistration } from "../../../lib/online-classes.mjs";
import { downloadClassCalendar } from "../../../lib/online-calendar.mjs";
import styles from "./registration.module.css";

const messages = {
  duplicate: "මෙම පන්තියට මේ ශිෂ්‍යයා සඳහා ලියාපදිංචියක් දැනටමත් ඇත. උදව් සඳහා ඇකඩමි කාර්යාලය අමතන්න.",
  limited: "උත්සාහ කිහිපයක් ලැබී තිබේ. කරුණාකර මඳ වේලාවකින් නැවත උත්සාහ කරන්න.",
  unavailable: "දැනට ලියාපදිංචි කළ නොහැක. කරුණාකර පසුව නැවත උත්සාහ කරන්න.",
};

export default function OnlineRegistration({ calendars, enabled }) {
  const [grade, setGrade] = useState(null);
  const [group, setGroup] = useState(null);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [success, setSuccess] = useState(null);
  const [copyError, setCopyError] = useState(false);
  const submission = useRef({ key: null, id: null });
  const busy = useRef(false);
  const successHeading = useRef(null);
  const slots = onlineClasses.filter((item) => item.grade === grade);
  const slot = slots.find((item) => item.group === group);

  async function submit(event) {
    event.preventDefault();
    if (busy.current) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    const input = { ...fields, grade, group, consent: fields.consent === "yes" };
    const result = validateRegistration(input);
    setErrors(result.errors);
    setMessage("");
    if (Object.keys(result.errors).length) {
      setMessage("ලියාපදිංචිය යැවීමට පෙර සලකුණු කළ තොරතුරු පරීක්ෂා කරන්න.");
      return;
    }
    const key = JSON.stringify({ grade, group, ...result.values });
    if (submission.current.key !== key) submission.current = { key, id: crypto.randomUUID() };

    busy.current = true;
    setPending(true);
    try {
      const response = await fetch("/api/online-registrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...input, requestId: submission.current.id }),
      });
      const data = await response.json();
      if (!response.ok || !data.invite || !validRegistrationCode(data.registrationCode)) {
        setErrors(data.errors ?? {});
        setMessage(messages[data.code] ?? messages.unavailable);
        return;
      }
      setSuccess({ ...data, studentName: result.values.student_name });
      requestAnimationFrame(() => successHeading.current?.focus());
    } catch {
      setMessage(messages.unavailable);
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  async function copyCodeAndOpenGroup() {
    setCopyError(false);
    try {
      await navigator.clipboard.writeText(success.registrationCode);
    } catch {
      setCopyError(true);
      return;
    }
    window.location.assign(success.invite);
  }

  function chooseGrade(value) {
    setGrade(value);
    setGroup(null);
    setErrors({});
    setMessage("");
  }

  return (
    <>
      <header className={styles.hero}>
        <div className={styles.heroArt} aria-hidden="true">
          <Image src="/online-registration/main-banner.webp" alt="" fill sizes="100vw" preload />
        </div>
        <div className={`container ${styles.heroContent}`}>
          <div className={styles.heroTimetable}>
            <table>
              <caption>පන්ති කාලසටහන</caption>
              <thead><tr><th scope="col">ශ්‍රේණිය</th><th scope="col">දිනය</th><th scope="col">වේලාව</th></tr></thead>
              <tbody>
                {onlineClasses.map((item) => (
                  <tr key={item.grade + "-" + (item.group ?? 0)} data-selected={item.grade === grade}>
                    <th scope="row">{item.grade}{item.group && <small> · {item.group}</small>}</th>
                    <td>{item.day}</td>
                    <td>{timetableLabel(item).slice(item.day.length + 3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className={styles.heroCopy}>
            <p className={styles.heroSubject}>2027 · සිංහල මාධ්‍යය</p>
            <h1>විද්‍යාව <span lang="en">Online Classes</span></h1>
            <div className={styles.heroBadges}>
              <span className={styles.heroGrade} aria-live="polite">{grade ? `${grade} ශ්‍රේණිය` : "6–11 ශ්‍රේණි"}</span>
              <strong className={styles.heroOffer}><span lang="en">December</span> පන්තිය නොමිලේ</strong>
            </div>
          </div>
          <div className={styles.heroTeacher}>
            <strong>වරුණ රත්නායක</strong>
            <span lang="en">Waruna Rathnayaka</span>
          </div>
        </div>
      </header>
      <div className={`container ${styles.body}`}>
        {success ? (
          <section className={styles.panel}>
            <h2 ref={successHeading} tabIndex={-1}>ලියාපදිංචිය සාර්ථකයි</h2>
            <p>{classLabel(slot)} · {timetableLabel(slot)}</p>
            <div className={styles.registrationCode}>
              <label htmlFor="registration-code">ලියාපදිංචි අංකය / Registration Code</label>
              <input id="registration-code" value={success.registrationCode} readOnly onFocus={(event) => event.target.select()} />
              <p>WhatsApp සමූහයට එක් වන විට ශිෂ්‍යයාගේ නමට ඉදිරියෙන් මේ කේතය යොදන්න.</p>
              <p className={styles.reference}><strong>{success.registrationCode} {success.studentName}</strong></p>
              <div className={styles.codeActions}>
                <button type="button" className="button" onClick={copyCodeAndOpenGroup}>කේතය Copy කර WhatsApp වෙත යන්න</button>
                <a className={styles.secondary} href={success.invite} target="_blank" rel="noopener noreferrer">WhatsApp සමූහය විවෘත කරන්න</a>
              </div>
              {copyError && <p className={styles.error} role="alert">කේතය තෝරා Copy කරලා, WhatsApp සමූහය විවෘත කරන්න.</p>}
            </div>
            <PrivacyNumbers />
            <CalendarActions slot={slot} calendars={calendars} />
          </section>
        ) : (
          <>
            <section className={styles.panel} aria-labelledby="grade-heading">
              <h2 id="grade-heading">ඔබේ ශ්‍රේණිය තෝරන්න</h2>
              <div className={styles.grades}>
                {grades.map((value) => (
                  <button key={value} type="button" aria-pressed={grade === value} aria-controls="selected-class"
                    disabled={pending} onClick={() => chooseGrade(value)}><strong>{value}</strong> ශ්‍රේණිය</button>
                ))}
              </div>
            </section>
            <div id="selected-class">
              {grade && (
                <div className={styles.details}>
                  <aside className={styles.panel}>
                    <h2>{grade} ශ්‍රේණියේ පන්ති විස්තර</h2>
                    <div className={styles.schedule}>
                      <h3>පන්ති වේලාව</h3>
                      <ul className={styles.timetable}>
                        {slots.map((item) => <li key={item.group ?? 0}>
                          {item.group && <span>කණ්ඩායම {item.group}</span>}
                          <strong>{timetableLabel(item)}</strong>
                        </li>)}
                      </ul>
                      <p className={styles.clue}>ශ්‍රී ලංකා වේලාවෙන් (Asia/Colombo)</p>
                    </div>
                    <Image className={styles.flyer} src={`/online-registration/grade-${grade}.webp`}
                      width={1672} height={941} unoptimized alt={`${grade} ශ්‍රේණියේ ඔන්ලයින් විද්‍යා පන්ති ප්‍රචාරක පත්‍රිකාව`} />
                    {slot && <CalendarActions slot={slot} calendars={calendars} />}
                  </aside>
                  <section className={styles.panel}>
                    <h2>ලියාපදිංචි පෝරමය</h2>
                    {!enabled && <p role="status">මෙය පෙරදසුනකි. මෙම පෝරමයෙන් ලියාපදිංචි තොරතුරු යැවිය නොහැක.</p>}
                    <form className={styles.form} onSubmit={submit} noValidate>
                      <fieldset disabled={pending}>
                        <legend>තෝරාගත් ශ්‍රේණිය · {grade}</legend>
                        {slots.length > 1 && (
                          <fieldset className={styles.groups} aria-describedby={errors.group ? "group-error" : undefined}>
                            <legend>පන්ති කණ්ඩායම තෝරන්න</legend>
                            {slots.map((item) => (
                              <label key={item.group}>
                                <input type="radio" name="class_group" required checked={group === item.group}
                                  onChange={() => setGroup(item.group)} />
                                <span><strong>කණ්ඩායම {item.group}</strong><br />{timetableLabel(item)}</span>
                              </label>
                            ))}
                            {errors.group && <span className={styles.error} id="group-error">{errors.group}</span>}
                          </fieldset>
                        )}
                        <div className={styles.fields}>
                          {registrationFields.map((field) => {
                            const phone = "phone" in field;
                            const optional = "optional" in field && field.optional;
                            return (
                              <label key={field.key}>
                                <span>{field.label} / <span lang="en">{field.englishLabel}</span></span>
                                <input name={field.key} type={phone ? "tel" : "text"} required={!optional} maxLength={phone ? 24 : field.max}
                                  autoComplete={phone ? "off" : field.key === "address" ? "address-level2" : "off"}
                                  placeholder={phone ? "07XXXXXXXX" : undefined}
                                  aria-invalid={!!errors[field.key]}
                                  aria-describedby={errors[field.key] ? field.key + "-error" : undefined} />
                                {errors[field.key] && <span className={styles.error} id={field.key + "-error"}>{errors[field.key]}</span>}
                              </label>
                            );
                          })}
                        </div>
                        <div className={styles.privacy} id="registration-privacy">
                          <strong>පෞද්ගලිකත්වය සහ WhatsApp</strong>
                          <p>මෙම තොරතුරු පන්ති ලියාපදිංචිය, පන්ති දැනුම්දීම් සහ දෙමාපියන් සම්බන්ධ කර ගැනීම සඳහා භාවිත කරයි. ඒවා බැලිය හැක්කේ බලයලත් ඇකඩමි කාර්යාල කාර්ය මණ්ඩලයටයි. වීථි ලිපිනය අවශ්‍ය නැත.</p>
                          <PrivacyNumbers />
                        </div>
                        <label className={styles.consent}>
                          <input name="consent" type="checkbox" value="yes" required aria-invalid={!!errors.consent}
                            aria-describedby={errors.consent ? "registration-privacy consent-error" : "registration-privacy"} />
                          <span>දෙමාපියෙකු හෝ භාරකරුවෙකු ලෙස ඉහත තොරතුරු භාවිතයට සහ WhatsApp සමූහයට එක්වීමේ ආරාධනය ලබා ගැනීමට මම එකඟ වෙමි.</span>
                        </label>
                        {errors.consent && <p className={styles.error} id="consent-error">{errors.consent}</p>}
                        {message && <p className={styles.error} role="alert">{message}</p>}
                        <button className="button" type="submit" disabled={pending || !enabled}>
                          {pending ? "ලියාපදිංචිය යවමින්…" : "ලියාපදිංචි වන්න"}
                        </button>
                      </fieldset>
                    </form>
                  </section>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </>
  );
}

function PrivacyNumbers() {
  return <p>WhatsApp සමූහයේ අනෙක් සාමාජිකයන්ට ඔබේ දුරකථන අංකය පෙනිය හැක. කුඩා වයසේ සිසුන් සඳහා දෙමාපියෙකු හෝ භාරකරුවෙකු සමූහයට එක්වීම සුදුසුයි.</p>;
}

function CalendarActions({ slot, calendars }) {
  const calendar = calendars[slot.grade + "-" + (slot.group ?? 0)];
  return (
    <div className={styles.calendar}>
      {calendar?.date && <button type="button" className={styles.secondary} onClick={() => downloadClassCalendar(slot, calendar.date)}>දින දර්ශනයට එක් කරන්න</button>}
      {calendar?.url && <a className={styles.secondary} href={calendar.url} target="_blank" rel="noopener noreferrer">පන්ති දින දර්ශනය විවෘත කරන්න</a>}
      {!calendar?.date && !calendar?.url && <p className={styles.clue}>පන්ති දිනය තහවුරු කළ පසු දින දර්ශනයට එක් කළ හැක.</p>}
    </div>
  );
}
