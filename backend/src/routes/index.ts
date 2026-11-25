// backend/src/routes/index.ts
import { Router } from "express";
import { health, listDocuments, createDocument, deleteDocument } from "../controllers/healthController";
import { listRuns, createRun, deleteRun } from "../controllers/runController";
import {
  summary, createAudit, listAudit, createApproval, listApprovals, deleteMe,
} from "../controllers/metadataController";
import { requireFirebaseAuth, requireAppCheck } from "../middleware/auth";
import { rateLimit } from "../middleware/rateLimit";

export const apiRouter = Router();

// Liveness needs no token so the host can probe the service.
apiRouter.get("/health", health);

// Everything below requires a verified Firebase ID token and App Check token.
apiRouter.use(requireFirebaseAuth, requireAppCheck, rateLimit);

apiRouter.get("/runs/summary", summary);
apiRouter.get("/runs", listRuns);
apiRouter.post("/runs", createRun);
apiRouter.delete("/runs/:id", deleteRun);
apiRouter.get("/documents", listDocuments);
apiRouter.post("/documents", createDocument);
apiRouter.delete("/documents/:id", deleteDocument);
apiRouter.post("/approvals", createApproval);
apiRouter.get("/approvals", listApprovals);
apiRouter.post("/audit", createAudit);
apiRouter.get("/audit", listAudit);
apiRouter.delete("/me", deleteMe);

export default apiRouter;
