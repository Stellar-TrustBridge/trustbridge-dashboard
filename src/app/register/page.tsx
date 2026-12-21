import { Suspense } from "react";
import { Loader2 } from "lucide-react";

import { RegisterClient } from "./RegisterClient";
import { isMaintenanceMode } from "@/lib/maintenance";

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[50vh] items-center justify-center text-muted-foreground">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          Loading registration...
        </div>
      }
    >
      <RegisterClient maintenanceMode={isMaintenanceMode()} />
    </Suspense>
  );
}
