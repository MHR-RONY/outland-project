// Demonstrates: an Origin and Sec-Fetch-Site check on every write, as defence in depth on top of SameSite cookies.
// Copied from the production source with only this header added. Not runnable on its own: the models, config and services around it are private.

// © 2026 Devstation IT (https://devstationit.com). All rights reserved.
// Author: Mhr Rony, CEO of Devstation IT (https://mhrrony.com).
import type { RequestHandler } from "express";
import { getConfig, type Config } from "../config/env";
import { AppError } from "../lib/errors";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

// Defense in depth on top of the cookie's SameSite attribute: a browser sends Origin and
// Sec-Fetch-Site on cross-site writes. Clients that send neither (curl, supertest) pass.
export function sameOrigin(config?: Config): RequestHandler {
  return (req, _res, next) => {
    if (!MUTATING_METHODS.has(req.method)) {
      next();
      return;
    }
    const origin = req.get("Origin");
    const foreignOrigin = origin !== undefined && origin !== (config ?? getConfig()).CLIENT_ORIGIN;
    if (foreignOrigin || req.get("Sec-Fetch-Site") === "cross-site") {
      next(new AppError(403, "BAD_ORIGIN", "Request origin is not allowed"));
      return;
    }
    next();
  };
}
