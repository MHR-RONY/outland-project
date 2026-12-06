// Demonstrates: admin two-factor auth. TOTP with replay protection, AES-256-GCM for the stored secret, and Argon2id recovery codes
// that are checked against every hash so timing does not reveal which one matched.
// Copied from the production source with only this header added. Not runnable on its own: the models, config and services around it are private.

// © 2026 Devstation IT (https://devstationit.com). All rights reserved.
// Author: Mhr Rony, CEO of Devstation IT (https://mhrrony.com).
import { argon2id, hash, verify } from "argon2";
import { createCipheriv, createDecipheriv, randomBytes, randomInt } from "node:crypto";
import { generateSecret as generateOtpSecret, generateURI, verifySync } from "otplib";
import { getConfig } from "../config/env";

// Pure helpers for admin TOTP. No database access here: lib/ stays testable without MongoDB.

const ISSUER = "OUTLAND";
const IV_BYTES = 12;
const TAG_BYTES = 16;

// RFC 6238 defaults (what every authenticator app uses): SHA1, 6 digits, 30 second step.
const PERIOD_S = 30;
// One step either side of now, for clock drift between the phone and the server.
const TOLERANCE_S = PERIOD_S;

export const RECOVERY_CODE_COUNT = 8;
export const RECOVERY_CODE_LENGTH = 10;
// No I, O, 0 or 1, so a code read off paper cannot be mistyped as another character.
const RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const RECOVERY_SHAPE = /^[ABCDEFGHJKLMNPQRSTUVWXYZ2-9]{10}$/;
const TOTP_SHAPE = /^\d{6}$/;
// OWASP minimum argon2id (19 MiB, 2 passes). A login checks up to 8 hashes, so the default
// 64 MiB each would need far more memory on a small instance; 50 bit codes do not need it.
const RECOVERY_HASH_OPTIONS = {
  type: argon2id,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

// ENCRYPTION_KEY is 32 random bytes in hex, so it is the AES-256 key as is. Changing it makes
// stored 2FA secrets and saved API keys unreadable. It is separate from JWT_SECRET on purpose.
function encryptionKey(): Buffer {
  return Buffer.from(getConfig().ENCRYPTION_KEY, "hex");
}

// Base64 of iv (12) + auth tag (16) + ciphertext.
export function encryptSecret(secret: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64");
}

// Throws when the value was tampered with or the key changed.
export function decryptSecret(stored: string): string {
  const data = Buffer.from(stored, "base64");
  if (data.length <= IV_BYTES + TAG_BYTES) throw new Error("Two-factor secret is malformed");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), data.subarray(0, IV_BYTES));
  decipher.setAuthTag(data.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
  return Buffer.concat([
    decipher.update(data.subarray(IV_BYTES + TAG_BYTES)),
    decipher.final(),
  ]).toString("utf8");
}

// Base32, 160 bits.
export function generateSecret(): string {
  return generateOtpSecret();
}

export function buildOtpauthUri(secret: string, email: string): string {
  return generateURI({ issuer: ISSUER, label: email, secret });
}

export type TotpResult = { valid: true; step: number } | { valid: false };

// `lastUsedStep` turns off replay: a code whose time step is at or below it is refused.
// `epoch` (seconds) exists for tests.
export function verifyTotp(
  secret: string,
  code: string,
  lastUsedStep?: number,
  epoch: number = Math.floor(Date.now() / 1000),
): TotpResult {
  const token = code.replace(/\s/g, "");
  if (!TOTP_SHAPE.test(token)) return { valid: false };
  try {
    const result = verifySync({
      secret,
      token,
      epoch,
      period: PERIOD_S,
      digits: 6,
      algorithm: "sha1",
      epochTolerance: TOLERANCE_S,
      afterTimeStep: lastUsedStep,
    });
    return result.valid && "timeStep" in result
      ? { valid: true, step: result.timeStep }
      : { valid: false };
  } catch {
    return { valid: false };
  }
}

export type CodeKind = "totp" | "recovery";

export function normalizeRecoveryCode(input: string): string {
  return input.replace(/[\s-]/g, "").toUpperCase();
}

export function classifyCode(input: string): CodeKind | null {
  if (TOTP_SHAPE.test(input.replace(/\s/g, ""))) return "totp";
  return RECOVERY_SHAPE.test(normalizeRecoveryCode(input)) ? "recovery" : null;
}

function randomRecoveryCode(): string {
  let code = "";
  for (let index = 0; index < RECOVERY_CODE_LENGTH; index += 1) {
    code += RECOVERY_ALPHABET.charAt(randomInt(RECOVERY_ALPHABET.length));
  }
  return code;
}

export interface RecoveryCodeSet {
  // Shown to the admin once, never stored.
  codes: string[];
  hashes: string[];
}

export async function generateRecoveryCodes(): Promise<RecoveryCodeSet> {
  const codes = Array.from({ length: RECOVERY_CODE_COUNT }, randomRecoveryCode);
  const hashes = await Promise.all(codes.map((code) => hash(code, RECOVERY_HASH_OPTIONS)));
  return { codes, hashes };
}

export interface RecoveryCodeMatch {
  // The stored hash that matched, for an atomic $pull. Null when nothing matched.
  matched: string | null;
  remaining: string[];
}

// Checks every hash, so the time taken does not show which slot matched.
export async function consumeRecoveryCode(
  input: string,
  hashes: readonly string[],
): Promise<RecoveryCodeMatch> {
  const normalized = normalizeRecoveryCode(input);
  if (!RECOVERY_SHAPE.test(normalized)) return { matched: null, remaining: [...hashes] };

  const results = await Promise.all(
    hashes.map((stored) => verify(stored, normalized).catch(() => false)),
  );
  const index = results.indexOf(true);
  const matched = index === -1 ? null : (hashes[index] ?? null);
  return { matched, remaining: hashes.filter((stored) => stored !== matched) };
}
