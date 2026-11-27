// backend/src/routes/index.ts
import { Router } from "express";
import { health } from "../controllers/healthController";
import { verifyAppCheck } from "../middleware/appcheck";
import { requireFirebaseAuth } from "../middleware/auth";
import { runsRouter } from "./runs";
import { auditRouter } from "./audit";
import { approvalsRouter } from "./approvals";
import { meRouter } from "./me";
import { persistenceRouter } from "./persistence";

export const apiRouter = Router();

apiRouter.get("/health", health);
apiRouter.use(verifyAppCheck, requireFirebaseAuth);
apiRouter.use(runsRouter, auditRouter, approvalsRouter, meRouter, persistenceRouter);

export default apiRouter;
