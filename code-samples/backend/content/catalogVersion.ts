// Demonstrates: cache invalidation by version. A successful admin write to a catalog area moves one number that the storefront compares.
// Copied from the production source with only this header added. Not runnable on its own: the models, config and services around it are private.

// © 2026 Devstation IT (https://devstationit.com). All rights reserved.
// Author: Mhr Rony, CEO of Devstation IT (https://mhrrony.com).
import { Router, type RequestHandler } from "express";
import { asyncHandler } from "../../lib/asyncHandler";
import { logger } from "../../lib/logger";
import { sendOk } from "../../lib/response";
import { Setting } from "../../models/Setting";

const KEY = "catalogVersion";
// Admin areas whose saves change what shoppers see on the home page and catalog.
const CATALOG_PATH =
  /^\/(products|home-sections|hero-banners|offers|categories|store-identity|inventory|reviews)(\/|$)/;

// Mounted under /api/admin. After a successful write to a catalog area, the version moves on.
export const bumpCatalogVersion: RequestHandler = (req, res, next) => {
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && CATALOG_PATH.test(req.path)) {
    res.on("finish", () => {
      if (res.statusCode >= 300) return;
      Setting.findOneAndUpdate({ key: KEY }, { $set: { value: Date.now() } }, { upsert: true }).catch(
        (error: unknown) => logger.error("catalog version bump failed", error),
      );
    });
  }
  next();
};

// GET /api/catalog-version: a number the storefront compares with the one it saved. Never cached.
export const catalogVersionRouter = Router();

catalogVersionRouter.get(
  "/",
  asyncHandler(async (_req, res) => {
    const row = await Setting.findOne({ key: KEY }).lean<{ value: number }>();
    sendOk(res, { version: row?.value ?? 0 });
  }),
);
