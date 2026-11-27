// components/ui/CapabilityBadge.tsx
import { Badge } from "@/src/components/ui/primitives";
import type { CapabilityStatus } from "@/src/domain/types";

export function CapabilityBadge({ status }: { status: CapabilityStatus["status"] }) {
  const map: Record<CapabilityStatus["status"], { tone: "teal" | "red" | "slate" | "amber"; label: string }> = {
    supported: { tone: "teal", label: "Local AI supported" },
    unavailable: { tone: "red", label: "Local AI unavailable" },
    checking: { tone: "slate", label: "Checking..." },
    unknown: { tone: "amber", label: "Local AI unknown" },
    downloadable: { tone: "slate", label: "Local AI downloadable" },
    downloading: { tone: "slate", label: "Downloading model..." },
    initialization_failed: { tone: "red", label: "Local model initialization failed" },
    inference_failed: { tone: "red", label: "Local inference failed" },
  } as Record<CapabilityStatus["status"], { tone: "teal" | "red" | "slate" | "amber"; label: string }>;
  const m = map[status];
  return <Badge tone={m.tone}>{m.label}</Badge>;
}

