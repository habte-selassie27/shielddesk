// backend/src/models/documentModel.ts
// Metadata-only shapes. Titles are hashed; raw text never has a field here.

export interface DocumentMetaRecord {
  id: string;
  titleHash: string;
  revision: number;
  charsOriginal: number;
  createdAt: number;
  updatedAt: number;
}

export interface NewDocumentMetaInput {
  id: string;
  titleHash: string;
  revision: number;
  charsOriginal: number;
  updatedAt: number;
  createdAt: number;
}

export interface RunRecord {
  id: string;
  userId?: string | null;
  policy: string;
  observedMode: string;
  status: string;
  durationMs?: number | null;
  latencyMs?: number | null;
  requestedMode?: string | null;
  observedSource?: string | null;
  payloadHash?: string | null;
  inputChars?: number | null;
  outputChars?: number | null;
  errorCode?: string | null;
  createdAt: number;
}

export type NewRunInput = RunRecord;
