import { Router } from "express";
import * as runs from "../controllers/runsController";

export const runsRouter = Router();
runsRouter.get("/runs/summary", runs.summary);
runsRouter.get("/runs", runs.list);
runsRouter.post("/runs", runs.create);
runsRouter.delete("/runs/:id", runs.remove);
