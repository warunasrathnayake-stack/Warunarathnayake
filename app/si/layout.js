import Shell from "../../components/shell";

export const metadata = {
  title: { default: "වරුණ විද්‍යා ඇකඩමිය", template: "%s | වරුණ විද්‍යා ඇකඩමිය" },
  description: "මහනුවර සහ පිළිමතලාවේ 6–11 ශ්‍රේණි සඳහා වරුණ රත්නායක සර්ගේ සිංහල මාධ්‍ය විද්‍යා පන්ති.",
};

export default function Layout({ children }) {
  return <Shell language="si">{children}</Shell>;
}
