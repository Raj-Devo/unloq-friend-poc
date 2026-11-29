import type { NextFunction, Request, Response } from "express";

export function requestLogger(req: Request, res: Response, next: NextFunction) {
  res.on("finish", () => console.log(`[http] ${new Date().toLocaleTimeString()} ${req.method} ${req.originalUrl.split("?")[0]} -> ${res.statusCode}${req.headers.authorization ? " [bearer]" : ""}`));
  next();
}
