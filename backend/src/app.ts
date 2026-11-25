// backend/src/app.ts
import express, { type NextFunction, type Request, type Response } from "express";
import apiRouter from "./routes";
import { config } from "./config";
import { requestId } from "./middleware/requestId";

const app = express();

app.disable("x-powered-by");
app.use((req: Request, res: Response, next: NextFunction) => {
  // CORS locked to a single configured origin.
  const origin = req.headers.origin;
  if (origin && origin === config.corsOrigin) res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Vary", "Origin");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Frame-Options", "DENY");
  if (req.method === "OPTIONS") {
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,DELETE,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization,X-Firebase-AppCheck,X-Request-Id");
    res.status(204).end();
    return;
  }
  next();
});
app.use(express.json({ limit: "32kb" }));
app.use(requestId);
app.use("/api/v1", apiRouter);
app.use("/api", apiRouter);

// No error message ever echoes request content (INV-03).
app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  void error;
  void _next;
  res.status(500).json({ ok: false, error: "unknown" });
});

export default app;
