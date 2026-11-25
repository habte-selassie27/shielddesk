import { Router } from "express";
import { remove } from "../controllers/meController";

export const meRouter = Router();
meRouter.delete("/me", remove);
