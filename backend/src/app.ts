// backend/src/app.ts
import express from "express";
import apiRouter from "./routes";

const app = express();
app.use(express.json({ limit: "32kb" }));
app.use("/api", apiRouter);

export default app;
