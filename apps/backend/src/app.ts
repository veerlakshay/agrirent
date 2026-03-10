import express from "express";
import type { NextFunction, Request, Response } from "express";

import { errorHandler, notFoundHandler } from "./middleware/error-handler";
import { requestLogger } from "./middleware/request-logger";
import { apiRouter } from "./routes/api";
import { healthRouter } from "./routes/health";

export const app = express();

app.use(requestLogger);
app.use((req: Request, res: Response, next: NextFunction) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

  if (req.method === "OPTIONS") {
    res.sendStatus(204);
    return;
  }

  next();
});
app.use(express.json());

app.use("/health", healthRouter);
app.use("/api", apiRouter);

app.use(notFoundHandler);
app.use(errorHandler);
