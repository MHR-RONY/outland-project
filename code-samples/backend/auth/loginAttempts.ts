// Demonstrates: login throttling kept in MongoDB. Counted before checked with an atomic upsert, per email and address, per address and per email,
// with a lock that only blocks the guessing address and a TTL index that cleans up.
// Copied from the production source with only this header added. Not runnable on its own: the models, config and services around it are private.

// © 2026 Devstation IT (https://devstationit.com). All rights reserved.
// Author: Mhr Rony, CEO of Devstation IT (https://mhrrony.com).
import { LoginAttempt, type ILoginAttempt } from "../../models/LoginAttempt";

// Hard lock: failures per (email, client IP). Someone guessing from one address locks only that
// address out of the account, never the owner who signs in from somewhere else.
export const LOGIN_MAX_FAILURES = 5;
// Soft limit: attempts per email across every address. It only stops a distributed attack.
export const EMAIL_MAX_ATTEMPTS = 50;
export const LOGIN_WINDOW_MS = 15 * 60 * 1000;
export const LOGIN_LOCK_MS = 15 * 60 * 1000;

// Per address across every email: stops one machine from trying many accounts. A completed
// sign-in gives its attempt back, so a busy office only counts its real failures.
export const IP_MAX_ATTEMPTS = 20;

const IP_MAX = 64;

// Ids cannot collide: an IP never contains "|", and the two kinds have different prefixes.
export const pairAttemptId = (email: string, ip: string): string =>
  `p:${ip.slice(0, IP_MAX)}|${email}`;
export const emailAttemptId = (email: string): string => `e:${email}`;
export const ipAttemptId = (ip: string): string => `i:${ip.slice(0, IP_MAX)}`;

// One counted attempt. Held from the claim (before the password or code is checked) until it
// is settled as a failure (kept), a half step (released) or a success (cleared).
export interface AttemptClaim {
  email: string;
  ip: string;
  pairCount: number;
}

export type ClaimResult = { ok: true; claim: AttemptClaim } | { ok: false; scope: "ip" | "email" };

// Window start, count and TTL are set once on insert; every call adds one. A finished window
// (and a finished lock) starts over.
async function bump(id: string, email: string, now: Date): Promise<ILoginAttempt> {
  await LoginAttempt.deleteOne({
    _id: id,
    windowStart: { $lte: new Date(now.getTime() - LOGIN_WINDOW_MS) },
    $or: [{ lockedUntil: { $exists: false } }, { lockedUntil: { $lte: now } }],
  });
  // Single atomic upsert; MongoDB retries a duplicate-key race on an equality upsert itself.
  const attempt = await LoginAttempt.findOneAndUpdate(
    { _id: id },
    {
      $inc: { count: 1 },
      $setOnInsert: {
        email,
        windowStart: now,
        expiresAt: new Date(now.getTime() + LOGIN_WINDOW_MS),
      },
    },
    { upsert: true, returnDocument: "after" },
  ).lean<ILoginAttempt>();
  if (!attempt) throw new Error("Login attempt counter was not written");
  return attempt;
}

// Counts the attempt first and decides afterwards, so parallel guesses cannot all slip past a
// check-then-count gap: of N simultaneous requests at most the allowed number get through.
// A request refused for its address does not touch the per-email counter, so one address can
// never push an account toward the soft limit by hammering a lock it already has.
export async function claimAttempt(
  email: string,
  ip: string,
  now: Date = new Date(),
): Promise<ClaimResult> {
  const pair = await bump(pairAttemptId(email, ip), email, now);
  const locked = pair.lockedUntil !== undefined && pair.lockedUntil.getTime() > now.getTime();
  if (locked || pair.count > LOGIN_MAX_FAILURES) return { ok: false, scope: "ip" };

  const fromIp = await bump(ipAttemptId(ip), email, now);
  if (fromIp.count > IP_MAX_ATTEMPTS) return { ok: false, scope: "ip" };

  const total = await bump(emailAttemptId(email), email, now);
  if (total.count > EMAIL_MAX_ATTEMPTS) return { ok: false, scope: "email" };

  return { ok: true, claim: { email, ip, pairCount: pair.count } };
}

// The attempt failed: it stays counted. Returns true when this failure is the one that starts
// the lock for the address.
export async function registerFailure(
  claim: AttemptClaim,
  now: Date = new Date(),
): Promise<boolean> {
  if (claim.pairCount < LOGIN_MAX_FAILURES) return false;
  const lockedUntil = new Date(now.getTime() + LOGIN_LOCK_MS);
  const locked = await LoginAttempt.updateOne(
    { _id: pairAttemptId(claim.email, claim.ip), lockedUntil: { $exists: false } },
    { $set: { lockedUntil, expiresAt: lockedUntil } },
  );
  return locked.modifiedCount === 1;
}

async function decrement(id: string): Promise<void> {
  await LoginAttempt.updateOne({ _id: id, count: { $gt: 0 } }, { $inc: { count: -1 } });
  await LoginAttempt.deleteOne({ _id: id, count: { $lte: 0 } });
}

// Gives this attempt back without touching earlier failures. For the password step of an account
// with 2FA: the password was right, so it is not a failure, but it must not reset the lock either.
export async function releaseAttempt(claim: AttemptClaim): Promise<void> {
  await Promise.all([
    decrement(pairAttemptId(claim.email, claim.ip)),
    decrement(ipAttemptId(claim.ip)),
    decrement(emailAttemptId(claim.email)),
  ]);
}

// A completed sign-in: the address starts clean and its attempt leaves the per-email count.
export async function clearAttempt(claim: AttemptClaim): Promise<void> {
  await Promise.all([
    LoginAttempt.deleteOne({ _id: pairAttemptId(claim.email, claim.ip) }),
    decrement(ipAttemptId(claim.ip)),
    decrement(emailAttemptId(claim.email)),
  ]);
}

// For the owner's seed and break-glass scripts: forget every counter of the account.
export async function clearAllAttempts(email: string): Promise<void> {
  await LoginAttempt.deleteMany({ email: email.trim().toLowerCase() });
}
