import { Router } from "express";
import * as approvals from "../controllers/approvalsController";

export const approvalsRouter = Router();
approvalsRouter.get("/approvals", approvals.list);
approvalsRouter.post("/approvals", approvals.create);
approvalsRouter.patch("/approvals/:id", approvals.patch);
approvalsRouter.post("/approvals/:id/consume", approvals.consume);
