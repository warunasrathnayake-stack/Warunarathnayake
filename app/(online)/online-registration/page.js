import OnlineRegistration from "./registration-form";
import { onlineClasses } from "../../../lib/online-classes.mjs";
import { getCalendarOptions } from "../../../lib/online-calendar.mjs";
import { onlineRegistrationEnabled } from "../../../lib/online-office";
import styles from "./registration.module.css";

const title = "2027 Online Classes | Waruna Rathnayaka";
const description = "වරුණ රත්නායක සර්ගේ 6–11 ශ්‍රේණි සිංහල මාධ්‍ය විද්‍යා පන්ති සඳහා ලියාපදිංචි වන්න.";
const registrationUrl = "https://waruna.ceyteq.online/online-registration";

export const metadata = {
  title,
  description,
  alternates: { canonical: registrationUrl },
  openGraph: {
    type: "website",
    locale: "si_LK",
    url: registrationUrl,
    siteName: "Waruna Science Academy",
    title,
    description,
    images: [{
      url: registrationUrl + "/2027-online-classes-share.jpg",
      width: 1200,
      height: 675,
      type: "image/jpeg",
      alt: "Waruna Rathnayaka 2027 Online Science Classes for Grades 6–11",
    }],
  },
};
export const dynamic = "force-dynamic";

export default function OnlineRegistrationPage() {
  const calendars = getCalendarOptions(onlineClasses, process.env.ONLINE_CLASS_START_DATES, process.env.ONLINE_CALENDAR_URL);
  return (
    <section className={styles.page}>
      <OnlineRegistration calendars={calendars} enabled={onlineRegistrationEnabled()} />
    </section>
  );
}
