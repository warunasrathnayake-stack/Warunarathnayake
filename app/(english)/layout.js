import Shell from "../../components/shell";

export const metadata = {
  title: { default: "Waruna Science Academy", template: "%s | Waruna Science Academy" },
  description: "Sinhala-medium Science for Grades 6–11 with Waruna Rathnayaka in Kandy and Pilimathalawa.",
};

export default function Layout({ children }) {
  return <Shell language="en">{children}</Shell>;
}
