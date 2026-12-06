// Demonstrates: image upload safety and processing with sharp. Real bytes are judged, pixels are capped, EXIF is applied then dropped,
// and responsive WebP variants are planned so an image is never enlarged or duplicated.
// Copied from the production source with only this header added. Not runnable on its own: the models, config and services around it are private.

// © 2026 Devstation IT (https://devstationit.com). All rights reserved.
// Author: Mhr Rony, CEO of Devstation IT (https://mhrrony.com).
import sharp from "sharp";
import { AppError } from "../../lib/errors";
import {
  IMAGE_VARIANT_NAMES,
  IMAGE_VARIANT_WIDTHS,
  type ImageVariantName,
} from "../../models/ImageAsset";

export const ALLOWED_MIMES = ["image/jpeg", "image/png", "image/webp", "image/avif"] as const;
export type AllowedMime = (typeof ALLOWED_MIMES)[number];

const EXTENSIONS: Record<AllowedMime, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

// Decoding stops here, so a tiny file that expands to a huge bitmap cannot exhaust memory.
export const MAX_INPUT_PIXELS = 80_000_000;
// WebP only. AVIF encodes several times slower for a modest size win at these widths, which is
// not worth the CPU on a small Render instance; revisit if image bandwidth becomes a real cost.
export const VARIANT_QUALITY = 80;

const TYPE_MESSAGE = "Upload a JPG, PNG, WebP or AVIF image.";
const UNREADABLE_MESSAGE =
  "We could not read that file as an image. Upload a JPG, PNG, WebP or AVIF photo.";

export function isAllowedMime(mime: string): mime is AllowedMime {
  return (ALLOWED_MIMES as readonly string[]).includes(mime);
}

export function typeRejected(): AppError {
  return new AppError(415, "IMAGE_TYPE", TYPE_MESSAGE);
}

export interface InspectedImage {
  mime: AllowedMime;
  ext: string;
  // After EXIF rotation, which is what the variants use.
  width: number;
  height: number;
}

function mimeOf(format: string | undefined, compression: string | undefined): AllowedMime | null {
  if (format === "jpeg") return "image/jpeg";
  if (format === "png") return "image/png";
  if (format === "webp") return "image/webp";
  if (format === "heif" && compression === "av1") return "image/avif";
  return null;
}

// Judges the real bytes, never the declared header: type, size in pixels, and a trial decode.
export async function inspectImage(buffer: Buffer, maxDimension: number): Promise<InspectedImage> {
  let meta: sharp.Metadata;
  try {
    meta = await sharp(buffer, { limitInputPixels: MAX_INPUT_PIXELS }).metadata();
  } catch {
    throw new AppError(400, "IMAGE_UNREADABLE", UNREADABLE_MESSAGE);
  }
  const mime = mimeOf(meta.format, meta.compression);
  if (!mime) throw new AppError(400, "IMAGE_TYPE", TYPE_MESSAGE);

  const swap = (meta.orientation ?? 1) >= 5;
  const width = (swap ? meta.height : meta.width) ?? 0;
  const height = (swap ? meta.width : meta.height) ?? 0;
  if (width < 1 || height < 1) throw new AppError(400, "IMAGE_UNREADABLE", UNREADABLE_MESSAGE);
  if (Math.max(width, height) > maxDimension || width * height > MAX_INPUT_PIXELS) {
    throw new AppError(
      400,
      "IMAGE_DIMENSIONS",
      `That image is too large to process. Keep its longest side under ${maxDimension} pixels.`,
    );
  }

  try {
    await sharp(buffer, { limitInputPixels: MAX_INPUT_PIXELS })
      .resize({ width: 64, withoutEnlargement: true })
      .toBuffer();
  } catch {
    throw new AppError(400, "IMAGE_UNREADABLE", UNREADABLE_MESSAGE);
  }
  return { mime, ext: EXTENSIONS[mime], width, height };
}

export interface PlannedVariant {
  name: ImageVariantName;
  width: number;
}

// Each name gets min(target, source width). A width already produced is skipped, so a 700 px
// source yields 320 and 700, a 200 px source yields only 200. Never enlarges, never duplicates.
export function planVariants(sourceWidth: number): PlannedVariant[] {
  const plan: PlannedVariant[] = [];
  let last = 0;
  for (const name of IMAGE_VARIANT_NAMES) {
    const width = Math.min(IMAGE_VARIANT_WIDTHS[name], sourceWidth);
    if (width <= last) continue;
    plan.push({ name, width });
    last = width;
  }
  return plan;
}

export interface RenderedVariant {
  data: Buffer;
  width: number;
  height: number;
  bytes: number;
}

// rotate() applies EXIF orientation first. Output carries no metadata (sharp drops it unless
// asked to keep it), so GPS and camera data never reach a variant. Alpha is kept by WebP.
export async function renderVariant(original: Buffer, width: number): Promise<RenderedVariant> {
  const { data, info } = await sharp(original, { limitInputPixels: MAX_INPUT_PIXELS })
    .rotate()
    .resize({ width, withoutEnlargement: true })
    .webp({ quality: VARIANT_QUALITY })
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height, bytes: info.size };
}
