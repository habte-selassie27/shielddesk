import type { RunCreateInput } from "../validators/run";

export interface RunRecord extends Omit<RunCreateInput, "documentId"> {
  userId?: string | null;
  documentId?: string | null;
}

export type NewRunInput = RunRecord;
