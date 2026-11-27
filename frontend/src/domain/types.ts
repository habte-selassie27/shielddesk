// src/domain/types.ts
// Application-level contracts. These are intentionally separate from SDK types.

export type Mode = "local" | "cloud" | "unknown";
export type Policy = "local-only" | "approved-hybrid";

export type InferenceModeId =
  | "only_on_device"
  | "prefer_on_device"
  | "only_in_cloud"
  | "prefer_in_cloud";

export type TaskType =
  | "summarize"
  | "action-items"
  | "risks"
  | "question"
  | "extract"
  | "rewrite"
  | "classify"
  | "cloud_analysis"
  | "local_scan_assist"
  | "local_summary"
  | "playground";

export type FindingCategory =
  | "email"
  | "phone"
  | "iban"
  | "card"
  | "ip"
  | "secret"
  | "identifier"
  | "finance"
  | "name"
  | "address"
  | "medical"
  | "custom"
  | "manual"
  | "model";

export type FindingSource = "rule" | "model" | "manual";
export type Confidence = "high" | "medium" | "low";
export type Severity = "critical" | "high" | "medium" | "low";

/** Sensitivity classification used by the inference router (Part 10.3). */
export type Sensitivity = "raw_sensitive" | "sanitized_approved" | "non_sensitive";
export type InferenceSource = "ON_DEVICE" | "IN_CLOUD" | "UNKNOWN";

export interface Finding {
  id: string;
  start: number;
  end: number;
  category: FindingCategory;
  replacement: string;
  source: FindingSource;
  /** Review state. Rejected findings are preserved but not applied. */
  accepted: boolean;
  confidence: Confidence;
  reason: string;
  /** Original substring; stored locally only. Used for stable placeholders. */
  value?: string;
  /** Derived from category. Critical types are locked (INV-05). */
  severity?: Severity;
  /** Versioned recognizer identity, e.g. 'regex.email.v1'. */
  detectorId?: string;
  /** Independent checksum / pattern validation outcome. */
  validation?: "validated" | "pattern-only" | "heuristic" | "not_applicable";
  /** Local clock timestamp of detection (never sent to the cloud). */
  detectedAt?: number;
  /** Secrets/credentials cannot be excluded without an audited double-confirm. */
  locked?: boolean;
  /** Set only by the explicit UNLOCK confirmation path. */
  unlocked?: boolean;
}

export interface DocumentVersion {
  revision: number;
  text: string;
  savedAt: number;
}

export interface Document {
  id: string;
  title: string;
  text: string;
  revision: number;
  updatedAt: number;
  createdAt?: number;
  category?: string;
  /** Local-only flag for the Favorites library filter. */
  favorite?: boolean;
  /** Local-only archive state; archived documents stay in IndexedDB. */
  archived?: boolean;
  format?: string;
  findings?: Finding[];
  versions?: DocumentVersion[];
}

export interface Approval {
  /** Unique approval id; one approval authorizes exactly one run (INV-13). */
  id: string;
  /** Single-use nonce. Marked consumed before the cloud call (INV-13). */
  nonce: string;
  payloadHash: string;
  revision: number;
  approvedAt: number;
  expiresAt: number;
  documentId?: string;
  usedAt?: number;
  revokedAt?: number;
}

export type RunStatus = "pending" | "completed" | "succeeded" | "blocked" | "failed" | "untrusted";

export interface Run {
  id: string;
  /** Shared across Workspace action, Firewall decision, inference and Inspector trace. */
  requestId?: string;
  policy: Policy;
  observedMode: Mode;
  status: RunStatus;
  durationMs?: number;
  latencyMs?: number;
  createdAt: number;
  task?: TaskType;
  modelConfig?: string;
  model?: string;
  inferenceSource?: string;
  redactionCount?: number;
  /** Privacy decision context recorded with the execution (metadata only). */
  privacyPolicy?: string;
  findingsCount?: number;
  approved?: boolean;
  fallback?: boolean;
  payloadHash?: string;
  documentId?: string;
  errorCode?: string;
  title?: string;
  /** The mode requested by the caller (displayed next to the observed source). */
  requestedMode?: InferenceModeId;
  /** Observed value reported by the Firebase AI Logic SDK. */
  observedSource?: InferenceSource;
  approvalId?: string;
  inputChars?: number;
  outputChars?: number;
}

export type AuditEventType =
  | "scan"
  | "redaction"
  | "approval"
  | "blocked"
  | "inference"
  | "document"
  | "policy"
  | "sync"
  | "data"
  | "payload-built"
  | "approval-created"
  | "approval-expired"
  | "approval-revoked"
  | "secret-unlock-confirmed"
  | "blocked-transmission"
  | "untrusted-run"
  | "request-created"
  | "scan-completed"
  | "sanitized"
  | "policy-decision"
  | "approval-recorded"
  | "inference-started"
  | "source-observed"
  | "cloud-fallback"
  | "result-delivered"
  | "capability-checked"
  | "data-cleared"
  | "export-created";

export type AuditSeverity = "info" | "success" | "warning" | "danger";

export interface AuditEvent {
  id: string;
  type: AuditEventType;
  severity: AuditSeverity;
  message: string;
  at: number;
  documentId?: string;
  runId?: string;
  meta?: Record<string, string | number | boolean | null>;
}

export interface SanitizedPayload {
  task: TaskType;
  instructions: string;
  document: string;
  question?: string;
  modelConfig: string;
}

export interface CapabilityStatus {
  status: "checking" | "supported" | "downloadable" | "downloading" | "unavailable"
    | "initialization_failed" | "inference_failed" | "unknown";
  /** App Check token state. Never include the token itself. */
  appCheck?: "token_ok" | "token_failed" | "unknown";
  cloud?: "reachable" | "unreachable" | "unknown";
  message?: string;
  checkedAt?: number;
  apiPresent?: boolean;
  browserName?: string;
  browserMajor?: number | null;
  browserSupported?: boolean;
  downloadProgress?: number | null;
}

export interface ConnectivityStatus {
  status: "online" | "offline" | "uncertain";
}

export type Theme = "light" | "dark";

export type PolicyPresetId = "balanced" | "banking" | "healthcare" | "legal" | "software" | "custom";

export interface PrivacyPolicyConfig {
  id: PolicyPresetId;
  name: string;
  description: string;
  enabledCategories: FindingCategory[];
  /** Categories that must be redacted before any cloud payload can be approved. */
  mandatoryCategories: FindingCategory[];
  customTerms: string[];
  allowCloud: boolean;
  updatedAt: number;
}

export type InferenceErrorCode =
  | "not-configured"
  | "local-unavailable"
  | "local-only-violation"
  | "approval-missing"
  | "approval-expired"
  | "payload-mismatch"
  | "revision-mismatch"
  | "cloud-blocked"
  | "network"
  | "quota"
  | "app-check"
  | "timeout"
  | "unknown";
