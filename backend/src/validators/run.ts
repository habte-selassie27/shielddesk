import { z } from "zod";
import { hex64, short } from "./common";

export const RunCreate = z.object({
  id: short,
  documentId: short.optional(),
  task: z.enum(["local_scan_assist", "local_summary", "cloud_analysis", "playground"]),
  requestedMode: z.enum(["only_on_device", "prefer_on_device", "prefer_in_cloud", "only_in_cloud"]),
  observedSource: z.enum(["ON_DEVICE", "IN_CLOUD", "UNKNOWN"]),
  model: z.string().max(80),
  status: z.enum(["succeeded", "failed", "blocked", "untrusted"]),
  latencyMs: z.number().int().min(0).max(120_000).optional(),
  payloadHash: hex64.optional(),
  inputChars: z.number().int().min(0).max(1_000_000),
  outputChars: z.number().int().min(0).max(1_000_000).optional(),
  errorCode: z.string().max(60).optional(),
  createdAt: z.number().int().min(0),
}).strict();

export type RunCreateInput = z.infer<typeof RunCreate>;
