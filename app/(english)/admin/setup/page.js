import OfficeSetup from "../../../../components/office-setup";

export const metadata = {
  title: "Set office password",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function SetupPage() {
  return <section className="container admin-wrap"><OfficeSetup /></section>;
}
