// backend/src/routes/index.ts
import { Router } from "express";
import { health, listDocuments, createDocument, deleteDocument } from "../controllers/healthController";
import { listRuns, createRun, deleteRun } from "../controllers/runController";

export const apiRouter = Router();

apiRouter.get("/health", health);
apiRouter.get("/documents", listDocuments);
apiRouter.post("/documents", createDocument);
apiRouter.delete("/documents/:id", deleteDocument);
apiRouter.get("/runs", listRuns);
apiRouter.post("/runs", createRun);
apiRouter.delete("/runs/:id", deleteRun);

export default apiRouter;
