// Demonstrates: step-up proof for risky admin actions: the admin's own password, then a one-time code when 2FA is on, with audited refusals.
// Copied from the production source with only this header added. Not runnable on its own: the models, config and services around it are private.

// © 2026 Devstation IT (https://devstationit.com). All rights reserved.
// Author: Mhr Rony, CEO of Devstation IT (https://mhrrony.com).
import { verify } from "argon2";
import type { Request } from "express";
import type { HydratedDocument } from "mongoose";
import { recordAudit } from "../../lib/audit";
import { AppError } from "../../lib/errors";
import { logger } from "../../lib/logger";
import type { AuditAction, AuditMeta } from "../../models/AuditLog";
import { User, type IUser } from "../../models/User";
import { getDummyHash } from "../auth/auth.service";
import { verifySecondFactor } from "../auth/secondFactor";

// What the acting admin sends again on actions that can create or take over an admin account:
// their own password and, when 2FA is on for them, a current TOTP or an unused recovery code.
export interface StepUpProof {
  currentPassword: string;
  code?: string | undefined;
}

// Audit entry written when the proof is refused. The reason is added to meta here, and the
// proof itself never is.
export interface StepUpFailure {
  action: AuditAction;
  meta?: AuditMeta;
}

// 400, not 401, so the admin UI does not read a typo as an expired session.
const wrongPassword = () =>
  new AppError(400, "INVALID_CURRENT_PASSWORD", "Current password is incorrect");
const invalidCode = () => new AppError(400, "INVALID_CODE", "Invalid or expired code");

async function reject(
  req: Request,
  actorId: string,
  failure: StepUpFailure,
  reason: string,
  error: AppError,
): Promise<never> {
  await recordAudit(req, {
    action: failure.action,
    actorId,
    success: false,
    meta: { ...failure.meta, reason },
  });
  throw error;
}

// A Google-only account has no hash; it takes the dummy path and can never pass.
async function passwordMatches(hash: string | undefined, password: string): Promise<boolean> {
  try {
    const valid = await verify(hash ?? (await getDummyHash()), password);
    return valid && hash !== undefined;
  } catch {
    logger.error("A stored password hash could not be verified");
    return false;
  }
}

// Part one: the acting admin's own password. Returns their document (with passwordHash) for
// callers that need the email.
export async function requirePassword(
  req: Request,
  actorId: string,
  password: string,
  failure: StepUpFailure,
): Promise<HydratedDocument<IUser>> {
  const doc = await User.findById(actorId).select("+passwordHash");
  if (!doc) throw new AppError(401, "UNAUTHENTICATED", "Authentication required");

  if (!(await passwordMatches(doc.passwordHash, password))) {
    return reject(req, actorId, failure, "wrong_current_password", wrongPassword());
  }
  return doc;
}

// Part two, only for an admin with 2FA on. The code goes through verifySecondFactor, so a spent
// TOTP step or recovery code cannot be replayed. Kept apart from the password so a caller can
// run its own input checks first and not burn a one-time code on a typo.
export async function requireSecondFactor(
  req: Request,
  doc: HydratedDocument<IUser>,
  code: string | undefined,
  failure: StepUpFailure,
): Promise<void> {
  if (doc.twoFactor?.enabled !== true) return;
  const actorId = String(doc._id);
  if (!code) await reject(req, actorId, failure, "missing_code", invalidCode());
  else if (!(await verifySecondFactor(actorId, code))) {
    await reject(req, actorId, failure, "bad_code", invalidCode());
  }
}

// Throws unless the acting admin proves it is really them: password, then code when 2FA is on.
export async function requireStepUp(
  req: Request,
  actorId: string,
  proof: StepUpProof,
  failure: StepUpFailure,
): Promise<HydratedDocument<IUser>> {
  const doc = await requirePassword(req, actorId, proof.currentPassword, failure);
  await requireSecondFactor(req, doc, proof.code, failure);
  return doc;
}
