// src/inference/approvalVerifier.ts
// Optional SECOND enforcement boundary: the metadata backend independently verifies
// the approval hash/revision/expiry and atomically consumes its nonce before the
// browser dispatches the cloud request. It never sees raw document text.

import { getAuth } from "firebase/auth";
import { getToken } from "firebase/app-check";
import { getConfig } from "@/src/inference/config";
import { getFirebaseApp, initAppCheck } from "@/src/inference/firebaseClient";

export interface ApprovalVerificationArgs {
  id: string;
  payloadHash: string;
  documentRevision: number;
  at: number;
}

export type ApprovalVerification = { ok: true } | { ok: false; reason: string };

function reasonFromCode(code: string): string {
  const match = /^approval_(.+)$/.exec(code);
  return match ? match[1] : "verification_failed";
}

export async function verifyApprovalOnServer(args: ApprovalVerificationArgs): Promise<ApprovalVerification> {
  const config = getConfig();
  if (!config.enableBackend) return { ok: true };

  const app = getFirebaseApp();
  if (!app) return { ok: false, reason: "not_configured" };

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  try {
    const user = getAuth(app).currentUser;
    if (user) headers.Authorization = `Bearer ${await user.getIdToken()}`;
    const appCheck = initAppCheck();
    if (appCheck) {
      const token = await getToken(appCheck);
      if (token.token) headers["X-Firebase-AppCheck"] = token.token;
    }
  } catch {
    return { ok: false, reason: "token_failed" };
  }

  try {
    const res = await fetch(`${config.backendUrl.replace(/\/$/, "")}/api/v1/approvals/${encodeURIComponent(args.id)}/consume`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        payloadHash: args.payloadHash,
        documentRevision: args.documentRevision,
        at: args.at,
      }),
    });
    const body = (await res.json()) as { ok?: boolean; error?: { code?: string } };
    return res.ok && body.ok ? { ok: true } : { ok: false, reason: reasonFromCode(body.error?.code ?? "verification_failed") };
  } catch {
    return { ok: false, reason: "backend_unreachable" };
  }
}
