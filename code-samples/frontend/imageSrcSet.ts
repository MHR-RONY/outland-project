// Demonstrates: responsive images from server-made variants: srcset building, a safe fallback for older products, and intrinsic sizes.
// Copied from the production source with only this header added.

// © 2026 Devstation IT (https://devstationit.com). All rights reserved.
// Author: Mhr Rony, CEO of Devstation IT (https://mhrrony.com).
import type { GalleryImage, ImageVariant, Product } from "@/data/products";

// What an <img> needs. width/height are the intrinsic size of `src`, so the browser can reserve space.
export type ImageSource = {
  src: string;
  srcSet?: string;
  width?: number;
  height?: number;
};

type Variants = GalleryImage["variants"];

// "url 320w, url 800w, url 1600w", smallest first. Absent variants are skipped.
export function buildSrcSet(variants: Variants): string | undefined {
  const list = [variants.thumb, variants.card, variants.detail].filter(
    (v): v is ImageVariant => !!v,
  );
  return list.length > 0 ? list.map((v) => `${v.url} ${v.width}w`).join(", ") : undefined;
}

// Picks the variant used as plain `src` (the fallback for browsers that ignore srcset).
export function sourceFromGallery(
  image: GalleryImage,
  prefer: "card" | "detail" = "card",
): ImageSource | null {
  const { thumb, card, detail } = image.variants;
  const main = prefer === "detail" ? (detail ?? card ?? thumb) : (card ?? detail ?? thumb);
  if (!main) return null;
  return {
    src: main.url,
    srcSet: buildSrcSet(image.variants),
    width: main.width,
    height: main.height,
  };
}

// The image at `index` of a product: processed variants when the API sent a gallery, otherwise the
// plain URL in `images` (older products and the mock catalog), with no srcset.
export function imageFor(
  product: Pick<Product, "images" | "gallery">,
  index = 0,
  prefer: "card" | "detail" = "card",
): ImageSource {
  const fromGallery = product.gallery?.[index];
  const source = fromGallery ? sourceFromGallery(fromGallery, prefer) : null;
  return source ?? { src: product.images[index] ?? "" };
}

// How many images a product has to show.
export function imageCount(product: Pick<Product, "images" | "gallery">): number {
  return Math.max(product.gallery?.length ?? 0, product.images.length);
}
