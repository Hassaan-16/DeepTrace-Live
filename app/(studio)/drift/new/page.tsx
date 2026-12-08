import { Suspense } from "react";
import DriftSetup from "@/components/DriftSetup";

export default function DriftSetupPage() {
  return (
    <Suspense fallback={<div className="pad">Loading drift setup…</div>}>
      <DriftSetup />
    </Suspense>
  );
}
