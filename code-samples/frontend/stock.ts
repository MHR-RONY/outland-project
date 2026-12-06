// Demonstrates: per-size stock helpers that fall back to a shared total for older products.
// Copied from the production source with only this header added.

// © 2026 Devstation IT (https://devstationit.com). All rights reserved.
// Author: Mhr Rony, CEO of Devstation IT (https://mhrrony.com).
import type { Product } from "@/data/products";

type StockInfo = Pick<Product, "stock" | "sizes" | "sizeStock">;

// Units of one size. A product without per-size counts shares its total across every size.
export function stockForSize(product: StockInfo, size: string | undefined): number {
  if (!product.sizeStock) return product.stock;
  return size === undefined ? product.stock : (product.sizeStock[size] ?? 0);
}

export function isSizeAvailable(product: StockInfo, size: string): boolean {
  return stockForSize(product, size) > 0;
}

// The size a quick add or a fresh product page should pick: the first one a shopper can buy.
export function firstAvailableSize(product: StockInfo): string {
  return product.sizes.find((s) => isSizeAvailable(product, s)) ?? product.sizes[0] ?? "OS";
}
