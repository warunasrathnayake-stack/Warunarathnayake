import "@fontsource/noto-sans-sinhala/sinhala-400.css";
import "@fontsource/noto-sans-sinhala/sinhala-700.css";
import Shell from "../../components/shell";

import styles from "./online-shell.module.css";

export default function Layout({ children }) {
  return <Shell language="si" bodyClassName={styles.onlineShell}>{children}</Shell>;
}
