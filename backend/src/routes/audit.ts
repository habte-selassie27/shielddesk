import { Router } from "express";
import * as audit from "../controllers/auditController";

export const auditRouter = Router();
auditRouter.get("/audit", audit.list);
auditRouter.post("/audit", audit.create);
