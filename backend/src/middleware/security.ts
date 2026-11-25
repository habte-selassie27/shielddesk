// backend/src/middleware/security.ts — helmet defaults + locked CORS + small strict JSON.
import cors from "cors";
import express from "express";
import helmet from "helmet";
import type { RequestHandler } from "express";
import { config } from "../config";

export function securityMiddleware(): RequestHandler[] {
  return [
    helmet(),
    cors({
      origin: config.corsOrigin,
      methods: ["GET", "POST", "PATCH", "DELETE"],
      allowedHeaders: ["Content-Type", "Authorization", "X-Firebase-AppCheck", "X-Request-Id"],
      maxAge: 600,
    }),
    express.json({ limit: "16kb", strict: true }),
  ];
}
