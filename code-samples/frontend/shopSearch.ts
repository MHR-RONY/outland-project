// Demonstrates: shop filters that live in the URL, so a filtered page can be shared and reloaded. Parse, serialise and map to API filters.
// Copied from the production source with only this header added.

// © 2026 Devstation IT (https://devstationit.com). All rights reserved.
// Author: Mhr Rony, CEO of Devstation IT (https://mhrrony.com).
import type { ProductFilters } from "@/services/productService";

export const SHOP_PAGE_SIZE = 24;
export const SORT_VALUES = ["newest", "price-asc", "price-desc", "popularity"] as const;
export type ShopSort = (typeof SORT_VALUES)[number];

// Everything the shop shows is derived from the URL, so a filtered page can be shared and reloaded.
export type ShopSearch = {
  category?: string;
  categoryId?: string;
  q?: string;
  sort?: ShopSort;
  sale?: boolean;
  sizes: string[];
  minPrice?: number;
  maxPrice?: number;
};

type ParamReader = { get(name: string): string | null };

function listParam(value: string | null): string[] {
  return value ? value.split(",").filter(Boolean) : [];
}

export function parseSearch(params: ParamReader): ShopSearch {
  const sort = params.get("sort");
  const sale = params.get("sale");
  const maxPrice = Number(params.get("maxPrice"));
  const minPrice = Number(params.get("minPrice"));
  return {
    category: params.get("category") ?? undefined,
    categoryId: params.get("categoryId") ?? undefined,
    q: params.get("q") ?? undefined,
    sort: SORT_VALUES.find((s) => s === sort),
    sale: sale === "true" ? true : sale === "false" ? false : undefined,
    sizes: listParam(params.get("sizes")),
    minPrice: Number.isFinite(minPrice) && minPrice > 0 ? minPrice : undefined,
    maxPrice: Number.isFinite(maxPrice) && maxPrice > 0 ? maxPrice : undefined,
  };
}

export function toQueryString(s: ShopSearch): string {
  const qs = new URLSearchParams();
  if (s.category) qs.set("category", s.category);
  if (s.categoryId) qs.set("categoryId", s.categoryId);
  if (s.q) qs.set("q", s.q);
  if (s.sort) qs.set("sort", s.sort);
  if (s.sale !== undefined) qs.set("sale", String(s.sale));
  if (s.sizes.length) qs.set("sizes", s.sizes.join(","));
  if (s.minPrice !== undefined) qs.set("minPrice", String(s.minPrice));
  if (s.maxPrice !== undefined) qs.set("maxPrice", String(s.maxPrice));
  return qs.toString();
}

export function shopFilters(search: ShopSearch): ProductFilters {
  return {
    category: search.category,
    categoryId: search.categoryId,
    search: search.q,
    sizes: search.sizes.length ? search.sizes : undefined,
    minPrice: search.minPrice,
    maxPrice: search.maxPrice,
    sale: search.sale || undefined,
    sort: search.sort ?? "newest",
    limit: SHOP_PAGE_SIZE,
  };
}
