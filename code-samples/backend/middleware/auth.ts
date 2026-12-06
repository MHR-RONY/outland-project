// Demonstrates: cookie JWT auth where the database, not the token, decides the role. A token version revokes old sessions, a disabled user is refused,
// denied admin access is audited, a first-login admin can reach only the setup route, and sub-admins are limited to the pages they were given.
// Copied from the production source with only this header added. Not runnable on its own: the models, config and services around it are private.

// © 2026 Devstation IT (https://devstationit.com). All rights reserved.
// Author: Mhr Rony, CEO of Devstation IT (https://mhrrony.com).
import type { Request, RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { isValidObjectId } from "mongoose";
import { z } from "zod";
import { getConfig, type Config, type Duration } from "../config/env";
import { asyncHandler } from "../lib/asyncHandler";
import { recordAudit } from "../lib/audit";
import { canAccess } from "../lib/adminPages";
import { AppError } from "../lib/errors";
import { User } from "../models/User";

export const AUTH_COOKIE = "token";

const roleSchema = z.enum(["customer", "admin"]);
// "tv" is the user's tokenVersion when the token was issued. Tokens minted before it existed
// have no claim and count as version 0.
const tokenPayloadSchema = z.object({
  sub: z.string().min(1),
  role: roleSchema,
  tv: z.number().int().nonnegative().default(0),
});

export type TokenClaims = z.infer<typeof tokenPayloadSchema>;

export interface AuthUser {
  id: string;
  role: z.infer<typeof roleSchema>;
  isSuperAdmin?: boolean;
  mustChangeCredentials?: boolean;
  permissions?: string[];
}

export interface TokenSubject extends AuthUser {
  tokenVersion?: number;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function signToken(
  user: TokenSubject,
  expiresIn?: Duration,
  config: Config = getConfig(),
): string {
  return jwt.sign({ role: user.role, tv: user.tokenVersion ?? 0 }, config.JWT_SECRET, {
    subject: user.id,
    expiresIn: expiresIn ?? config.JWT_EXPIRES_IN,
    algorithm: "HS256",
  });
}

// Signature and shape check only. Whether the user still exists is decided by loadSession.
export function readTokenClaims(token: unknown): TokenClaims | null {
  if (typeof token !== "string" || token === "") return null;
  try {
    const decoded = jwt.verify(token, getConfig().JWT_SECRET, { algorithms: ["HS256"] });
    const parsed = tokenPayloadSchema.safeParse(decoded);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

type DenyReason = "unknown_user" | "disabled" | "stale_token";

type Session =
  | { ok: true; user: AuthUser }
  | { ok: false; reason: "anonymous" }
  | { ok: false; reason: DenyReason; actorId: string };

// One lookup per request. The database, not the token, decides the role.
async function loadSession(token: unknown): Promise<Session> {
  const claims = readTokenClaims(token);
  if (!claims) return { ok: false, reason: "anonymous" };

  const doc = isValidObjectId(claims.sub)
    ? await User.findById(claims.sub)
        .select("role disabled tokenVersion isSuperAdmin mustChangeCredentials permissions")
        .lean()
    : null;
  if (!doc) return { ok: false, reason: "unknown_user", actorId: claims.sub };
  if (doc.disabled) return { ok: false, reason: "disabled", actorId: claims.sub };
  // Lean documents skip schema defaults, so a user created before the field existed has none.
  if ((doc.tokenVersion ?? 0) !== claims.tv) {
    return { ok: false, reason: "stale_token", actorId: claims.sub };
  }
  return {
    ok: true,
    user: {
      id: String(doc._id),
      role: doc.role,
      isSuperAdmin: doc.isSuperAdmin === true,
      mustChangeCredentials: doc.mustChangeCredentials === true,
      ...(doc.permissions ? { permissions: doc.permissions } : {}),
    },
  };
}

const unauthenticated = () => new AppError(401, "UNAUTHENTICATED", "Authentication required");

export const requireAuth: RequestHandler = asyncHandler(async (req, _res, next) => {
  const session = await loadSession(req.cookies?.[AUTH_COOKIE]);
  if (!session.ok) throw unauthenticated();
  req.user = session.user;
  next();
});

// For routes that also serve guests: a missing, stale or disabled session continues as a guest.
export const optionalAuth: RequestHandler = asyncHandler(async (req, _res, next) => {
  const session = await loadSession(req.cookies?.[AUTH_COOKIE]);
  if (session.ok) req.user = session.user;
  next();
});

// Does its own lookup, so it is safe to use on its own on every /api/admin route.
// An admin who still has the credentials they were handed (mustChangeCredentials) can reach
// nothing except the setup route, which is the only one built with allowPendingSetup.
function adminGate(allowPendingSetup: boolean): RequestHandler {
  return asyncHandler(async (req, _res, next) => {
    await checkAdmin(req, allowPendingSetup);
    next();
  });
}

async function checkAdmin(req: Request, allowPendingSetup: boolean): Promise<void> {
  const session = await loadSession(req.cookies?.[AUTH_COOKIE]);
  if (!session.ok) {
    // A validly signed token that no longer works is worth a record; an anonymous call is not.
    if (session.reason !== "anonymous") {
      await recordAudit(req, {
        action: "admin.access.denied",
        actorId: session.actorId,
        success: false,
        meta: { reason: session.reason },
      });
    }
    throw unauthenticated();
  }
  if (session.user.role !== "admin") {
    await recordAudit(req, {
      action: "admin.access.denied",
      actorId: session.user.id,
      success: false,
      meta: { reason: "not_admin" },
    });
    throw new AppError(403, "FORBIDDEN", "Admin access required");
  }
  if (session.user.mustChangeCredentials && !allowPendingSetup) {
    throw new AppError(
      403,
      "CREDENTIALS_SETUP_REQUIRED",
      "Choose your own email and password before using the admin panel",
    );
  }
  // A sub admin only reaches the areas of the pages the owner gave them.
  if (!canAccess(session.user, req.originalUrl, req.method)) {
    await recordAudit(req, {
      action: "admin.access.denied",
      actorId: session.user.id,
      success: false,
      meta: { reason: "no_page_access" },
    });
    throw new AppError(
      403,
      "PAGE_NOT_ALLOWED",
      "Your access to this part of the admin panel does not allow this",
    );
  }
  req.user = session.user;
}

export const requireAdmin: RequestHandler = adminGate(false);
// Only for the one-time credential setup route.
export const requireAdminPendingSetup: RequestHandler = adminGate(true);
