import type { Request, Response } from "express";
import { summaryService } from "../services/summaryService";

export async function remove(req: Request, res: Response): Promise<void> {
  await summaryService.deleteAll(String(req.uid));
  res.status(204).end();
}
