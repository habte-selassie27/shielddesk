// backend/src/app.ts — composition root. No business rules here.
import express from "express";
import apiRouter from "./routes";
import { requestId } from "./middleware/requestId";
import { securityMiddleware } from "./middleware/security";
import { rateLimit } from "./middleware/rateLimit";
import { errorHandler } from "./middleware/error";

const app = express();

app.disable("x-powered-by");
app.use(requestId);
app.use(...securityMiddleware());
app.use(rateLimit);
app.use("/api/v1", apiRouter);
app.use("/api", apiRouter);
app.use(errorHandler);

export default app;
