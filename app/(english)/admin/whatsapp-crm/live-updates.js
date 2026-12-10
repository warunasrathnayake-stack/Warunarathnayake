"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export default function LiveUpdates({ contact }) {
  const [changed, setChanged] = useState(false);
  const router = useRouter();
  useEffect(() => {
    let previous;
    let cancelled = false;
    async function update() {
      if (document.hidden) return;
      try {
        const url = "/api/whatsapp/activity" + (contact ? "?contact=" + contact : "");
        const response = await fetch(url, { cache:"no-store" });
        if (!response.ok || cancelled) return;
        const latest = await response.text();
        if (!cancelled && previous !== undefined && latest !== previous) setChanged(true);
        previous = latest;
      } catch {
        // A later poll resumes after transient connectivity issues.
      }
    }
    update();
    const timer = setInterval(update, 12000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [contact]);
  return changed && <p role="status">
    New WhatsApp activity is available.{" "}
    <button className="button" onClick={() => { setChanged(false); router.refresh(); }}>Refresh messages</button>
  </p>;
}
