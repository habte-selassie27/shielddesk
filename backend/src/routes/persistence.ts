import { Router } from "express";
import * as persistence from "../controllers/persistenceController";

export const persistenceRouter = Router();

persistenceRouter.get("/privacy-policies", persistence.listPrivacyPolicies);
persistenceRouter.post("/privacy-policies", persistence.createPrivacyPolicy);

persistenceRouter.get("/redaction-sessions", persistence.listRedactionSessions);
persistenceRouter.post("/redaction-sessions", persistence.createRedactionSession);

persistenceRouter.get("/benchmark-runs", persistence.listBenchmarkRuns);
persistenceRouter.post("/benchmark-runs", persistence.createBenchmarkRun);

persistenceRouter.get("/storage-backups", persistence.listStorageBackups);
persistenceRouter.post("/storage-backups", persistence.createStorageBackup);

persistenceRouter.get("/sync-events", persistence.listSyncEvents);
persistenceRouter.post("/sync-events", persistence.createSyncEvent);
persistenceRouter.patch("/sync-events/:id", persistence.patchSyncEvent);

persistenceRouter.get("/user-preferences", persistence.listUserPreferences);
persistenceRouter.get("/user-preferences/:key", persistence.getUserPreference);
persistenceRouter.post("/user-preferences", persistence.setUserPreference);
