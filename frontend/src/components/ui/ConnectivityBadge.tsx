import { Badge } from "@/src/components/ui/primitives";
import type { ConnectivityStatus } from "@/src/domain/types";

export function ConnectivityBadge({ status }: { status: ConnectivityStatus["status"] }) {
  const map: Record<ConnectivityStatus["status"], { tone: "teal" | "red" | "amber"; label: string }> = {
    online: { tone: "teal", label: "Online" },
    offline: { tone: "red", label: "Offline" },
    uncertain: { tone: "amber", label: "Connectivity uncertain" },
  };
  const m = map[status];
  return <Badge tone={m.tone}>{m.label}</Badge>;
}
