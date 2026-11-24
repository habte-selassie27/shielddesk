// src/components/ui/InferenceBadge.tsx
// Displays the OBSERVED source, never the requested one as the truth (INV-23).

import { Badge, type BadgeTone } from "@/src/components/ui/primitives";
import type { InferenceSource, InferenceModeId } from "@/src/domain/types";

const TONE: Record<InferenceSource, BadgeTone> = {
  ON_DEVICE: "green",
  IN_CLOUD: "blue",
  UNKNOWN: "amber",
};

const ICON: Record<InferenceSource, string> = {
  ON_DEVICE: "●",
  IN_CLOUD: "☁",
  UNKNOWN: "?",
};

export function InferenceBadge({ source }: { source: InferenceSource }) {
  return (
    <Badge tone={TONE[source]}>
      <span aria-hidden="true">{ICON[source]}</span> {source}
    </Badge>
  );
}

export function ModeBadge({ mode }: { mode: InferenceModeId | undefined }) {
  return <Badge tone="slate">{mode ? mode.replaceAll("_", " ") : "not requested"}</Badge>;
}
