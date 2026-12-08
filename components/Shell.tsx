"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { getSettings, listJobs } from "@/lib/api";
import { useDemoRevision } from "@/lib/use-demo";

type NavItem = {
  href: string;
  label: string;
  icon?: string;
  glyph?: "stones";
};

const NAV: NavItem[] = [
  { href: "/home", label: "Home", icon: "M4 11 L12 4 L20 11 V20 H14 V14 H10 V20 H4 Z" },
  { href: "/debris", label: "Debris", glyph: "stones" },
  { href: "/oil", label: "Oil", icon: "M12 3 C8 8 6 11 6 14 A6 6 0 0 0 18 14 C18 11 16 8 12 3 Z" },
  { href: "/map", label: "Map", icon: "M12 21 S5 14 5 9 A7 7 0 0 1 19 9 C19 14 12 21 12 21 Z M12 11.5 A2 2 0 1 0 12 7.5 A2 2 0 0 0 12 11.5 Z" },
  { href: "/jobs", label: "Jobs", icon: "M5 6 H19 M5 12 H19 M5 18 H13" },
  { href: "/settings", label: "Settings", icon: "M4 8 H14 M18 8 H20 M4 16 H8 M12 16 H20 M14 5 V11 M8 13 V19" },
];

function NavGlyph({ item }: { item: NavItem }) {
  if (item.glyph === "stones") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="glyph-stones">
        {/* Bottom stone */}
        <path d="M5.5 17.8 C5.2 16.4 7.4 15.2 10.2 15 C13.4 14.8 17.2 15.6 17.6 17.2 C18 18.8 15.2 20.6 11.6 20.8 C8 21 5.8 19.2 5.5 17.8 Z" />
        {/* Middle stone */}
        <path d="M4.8 12.2 C4.6 10.6 7.2 9.2 10.6 9 C14.2 8.8 17.4 9.8 17.6 11.4 C17.8 13 14.8 14.6 11 14.8 C7.2 15 5 13.8 4.8 12.2 Z" />
        {/* Top stone */}
        <path d="M8.2 6.4 C8 5 10.2 3.8 12.8 3.6 C15.4 3.4 17.6 4.4 17.8 5.8 C18 7.2 15.6 8.6 12.8 8.8 C10 9 8.4 7.8 8.2 6.4 Z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={item.icon} />
    </svg>
  );
}

function titleFor(path: string): string {
  if (path === "/home") return "Home";
  if (path.startsWith("/debris")) return "Debris analysis";
  if (path.startsWith("/oil")) return "Oil analysis";
  if (path.startsWith("/drift/new")) return "Drift setup";
  if (path.startsWith("/drift")) return "Drift results";
  if (path.startsWith("/map")) return "Detection map";
  if (path.startsWith("/jobs")) return "Processing jobs";
  if (path.startsWith("/settings")) return "Settings";
  return "DeepTrace";
}

function mapMode(path: string): boolean {
  return path === "/map" || path.startsWith("/drift") || /^\/oil\/[^/]+/.test(path);
}

export default function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const rev = useDemoRevision();
  const [name, setName] = useState("");
  const [pulse, setPulse] = useState("Idle");
  const title = titleFor(path);

  useEffect(() => {
    document.title = `${title} · DeepTrace`;
  }, [title]);

  useEffect(() => {
    if (rev === 0) return;
    let cancel = false;
    Promise.all([getSettings(), listJobs()]).then(([settings, jobs]) => {
      if (cancel) return;
      setName(settings.installationName);
      const running = jobs.filter((job) => job.status === "running").length;
      const queued = jobs.filter((job) => job.status === "queued").length;
      if (running && queued) setPulse(`${running} running · ${queued} queued`);
      else if (running) setPulse(`${running} running`);
      else if (queued) setPulse(`${queued} queued`);
      else setPulse("Idle");
    });
    return () => {
      cancel = true;
    };
  }, [rev]);

  const live = pulse.includes("running") || pulse.includes("queued");

  return (
    <div className="shell">
      <aside className="rail">
        <div className="brand" title="DeepTrace" aria-label="DeepTrace">
          <svg className="brand-waves" viewBox="0 0 28 22" aria-hidden="true">
            <path d="M2 7.5 C5.5 4.5 8.5 4.5 12 7.5 C15.5 10.5 18.5 10.5 22 7.5 C24 6 25.5 5.5 26 5.5" />
            <path d="M2 12.5 C5.5 9.5 8.5 9.5 12 12.5 C15.5 15.5 18.5 15.5 22 12.5 C24 11 25.5 10.5 26 10.5" />
            <path d="M2 17.5 C5.5 14.5 8.5 14.5 12 17.5 C15.5 20.5 18.5 20.5 22 17.5 C24 16 25.5 15.5 26 15.5" />
          </svg>
        </div>
        <nav>
          {NAV.map((item) => {
            const active = item.href === "/home" ? path === "/home" : path === item.href || path.startsWith(`${item.href}/`);
            return (
              <Link key={item.href} href={item.href} className={active ? "nav-link active" : "nav-link"} title={item.label}>
                <NavGlyph item={item} />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <Link href="/jobs" className={live ? "rail-foot live" : "rail-foot"} title={pulse} aria-label={pulse}>
          {live ? "Live" : "Idle"}
        </Link>
      </aside>
      <div className="main">
        <header className="topbar">
          <div className="crumb">{title}</div>
          <div className="who">
            <span className="inst">{name || "…"}</span>
            <span className="analyst">Analyst · this computer</span>
            <Link href="/jobs" className={live ? "jobchip live" : "jobchip"}>
              {pulse}
            </Link>
          </div>
        </header>
        <div className={mapMode(path) ? "stage" : "stage scroll"}>{children}</div>
      </div>
    </div>
  );
}
