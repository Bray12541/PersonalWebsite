import { SystemPanel } from "@/components/public/SystemPanel";
import { getSystemSpecs, getSystemUsage } from "@/lib/system";

export async function SystemTelemetry() {
  const [specs, usage] = await Promise.all([
    getSystemSpecs(),
    getSystemUsage(),
  ]);

  return <SystemPanel specs={specs} initialUsage={usage} />;
}
