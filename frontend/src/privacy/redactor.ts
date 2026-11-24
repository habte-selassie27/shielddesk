// src/privacy/redactor.ts

import { applyRedactions } from "@/src/privacy/scanner";
import type { Finding } from "@/src/domain/types";

export const Redactor = {
  apply(text: string, findings: Finding[]) {
    return applyRedactions(text, findings);
  },
};
