import OnlineRegistration from "./registration-form";
import { onlineClasses } from "../../../lib/online-classes.mjs";
import { getCalendarOptions } from "../../../lib/online-calendar.mjs";
import { onlineRegistrationEnabled } from "../../../lib/online-office";
import styles from "./registration.module.css";

export const metadata = {
  title: "2027 ඔන්ලයින් විද්‍යා පන්ති ලියාපදිංචිය",
  description: "වරුණ රත්නායක සර්ගේ 6–11 ශ්‍රේණි ඔන්ලයින් විද්‍යා පන්ති සඳහා ලියාපදිංචි වන්න.",
};
export const dynamic = "force-dynamic";

export default function OnlineRegistrationPage() {
  const calendars = getCalendarOptions(onlineClasses, process.env.ONLINE_CLASS_START_DATES, process.env.ONLINE_CALENDAR_URL);
  return (
    <section className={styles.page}>
      <header className={styles.hero}>
        <div className="container">
          <p>වරුණ රත්නායක · සිංහල මාධ්‍යය</p>
          <h1>2027 ඔන්ලයින් විද්‍යා පන්ති</h1>
          <p>6–11 ශ්‍රේණි සඳහා ලියාපදිංචිය · දෙසැම්බර් පන්ති නොමිලේ</p>
        </div>
      </header>
      <OnlineRegistration calendars={calendars} enabled={onlineRegistrationEnabled()} />
    </section>
  );
}
