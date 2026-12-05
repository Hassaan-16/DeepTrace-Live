import type { ReactNode } from "react";
import Shell from "@/components/Shell";
import "./globals.css";

export const metadata = {
  title: "DeepTrace",
  description: "DeepTrace analyst demo — debris model live; oil marked as work in progress.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <p className="demo-banner">
          Demo · Debris model live · Oil sample-only · One analyst
        </p>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
