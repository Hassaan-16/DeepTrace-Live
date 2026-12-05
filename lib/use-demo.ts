"use client";

import { useEffect, useState } from "react";
import { subscribe, tick } from "./demo-store";

/**
 * Re-renders after the demo store changes. Stays at 0 during server render
 * so the first paint does not read localStorage.
 * The design polls jobs every 5 seconds; this demo ticks faster so a sample
 * job can be watched through queued → running → completed.
 */
export function useDemoRevision(): number {
  const [rev, setRev] = useState(0);
  const [on, setOn] = useState(false);
  useEffect(() => {
    setOn(true);
    tick();
    const unsub = subscribe(() => setRev((n) => n + 1));
    const id = window.setInterval(() => tick(), 400);
    return () => {
      unsub();
      window.clearInterval(id);
    };
  }, []);
  return on ? rev + 1 : 0;
}
