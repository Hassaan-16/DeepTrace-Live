import type { ReactNode } from "react";
import Shell from "@/components/Shell";

export default function StudioLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <p className="demo-banner">
        Demo · Debris model live · Oil sample-only · One analyst
      </p>
      <Shell>{children}</Shell>
    </>
  );
}
