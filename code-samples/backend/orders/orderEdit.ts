// Demonstrates: editing a live order safely. Extra stock is taken with one conditional update per line and given back if anything fails,
// closed orders are locked, the write is conditional on the status that was checked, and every change is written as a readable history line.
// Copied from the production source with only this header added. Not runnable on its own: the models, config and services around it are private.

// © 2026 Devstation IT (https://devstationit.com). All rights reserved.
// Author: Mhr Rony, CEO of Devstation IT (https://mhrrony.com).
import type { HydratedDocument } from "mongoose";
import { AppError } from "../../lib/errors";
import { logger } from "../../lib/logger";
import { Order, type IOrder, type IOrderItem, type IShippingAddress } from "../../models/Order";
import { LEGACY_STOCK_FILTER, Product, isSizeStocked } from "../../models/Product";
import { getImageService } from "../images";
import { recordMovements } from "../inventory/stockLog";
import { toProductDto } from "../products/products.service";
import { MAX_QTY, type EditOrderInput } from "./orders.schemas";
import {
  addStock,
  isSettledByHand,
  stockDemand,
  toAdminOrderView,
  type AdminOrderView,
  type StockLine,
} from "./orders.service";
import { fromCents, toCents } from "./pricing";

type OrderDoc = HydratedDocument<IOrder>;
type WantedLine = { productId: string; size: string; qty: number; price?: number };
type ProductMap = Map<string, Awaited<ReturnType<typeof Product.find>>[number]>;

// Once the goods have left or the order is closed, the lines and the amount are history.
const CLOSED = new Set(["cancelled", "returned", "delivered"]);

const keyOf = (productId: string, size: string) => JSON.stringify([productId, size]);
const taka = (n: number) => `৳${n.toLocaleString("en-IN")}`;

function mergeWanted(items: NonNullable<EditOrderInput["items"]>): WantedLine[] {
  const merged = new Map<string, WantedLine>();
  for (const i of items) {
    const key = keyOf(i.productId, i.size);
    const prev = merged.get(key);
    const qty = (prev?.qty ?? 0) + i.qty;
    if (qty > MAX_QTY) {
      throw new AppError(400, "VALIDATION_ERROR", `Quantity per item cannot exceed ${MAX_QTY}`);
    }
    const price = i.price ?? prev?.price;
    merged.set(key, {
      productId: i.productId,
      size: i.size,
      qty,
      ...(price === undefined ? {} : { price }),
    });
  }
  return [...merged.values()];
}

// Lines that were already on the order keep their name and price unless the team sets a new
// price. A line added now takes the product's current price.
async function buildItems(
  order: OrderDoc,
  wanted: WantedLine[],
): Promise<{ items: IOrderItem[]; products: ProductMap }> {
  const before = new Map(order.items.map((i) => [keyOf(i.productId, i.size), i]));
  const ids = [...new Set(wanted.map((w) => w.productId))];
  const products: ProductMap = new Map(
    (await Product.find({ _id: { $in: ids } })).map((p) => [String(p._id), p]),
  );
  const galleryIds = [
    ...new Set([...products.values()].flatMap((p) => (p.gallery ?? []).map((ref) => ref.imageId))),
  ];
  const imageMap = galleryIds.length === 0 ? undefined : await getImageService().get(galleryIds);

  const items = wanted.map((w): IOrderItem => {
    const existing = before.get(keyOf(w.productId, w.size));
    const product = products.get(w.productId);
    if (!existing) {
      if (!product) {
        throw new AppError(404, "PRODUCT_NOT_FOUND", "A product you added is no longer available");
      }
      if (!product.sizes.includes(w.size)) {
        throw new AppError(
          400,
          "INVALID_VARIANT",
          `Size "${w.size}" is not available for ${product.name}`,
        );
      }
    }
    const price =
      w.price ?? existing?.price ?? (product ? (product.discountPrice ?? product.price) : 0);
    const image =
      existing?.image ?? (product ? toProductDto(product, imageMap).images[0] : undefined);
    return {
      productId: w.productId,
      name: existing?.name ?? product?.name ?? "Product",
      price,
      size: w.size,
      qty: w.qty,
      ...(image ? { image } : {}),
    };
  });
  return { items, products };
}

interface StockMoves {
  taken: StockLine[];
  returned: StockLine[];
}

// Takes the extra units an edit needs (one conditional update per line, so stock never goes
// negative) and works out what to give back. Units go back only after the order is saved.
async function takeExtraStock(
  order: OrderDoc,
  items: IOrderItem[],
  products: ProductMap,
): Promise<StockMoves> {
  const oldDemand = new Map(stockDemand(order.items).map((l) => [keyOf(l.productId, l.size), l]));
  const newDemand = new Map(stockDemand(items).map((l) => [keyOf(l.productId, l.size), l]));
  const taken: StockLine[] = [];
  try {
    for (const [key, line] of newDemand) {
      const extra = line.qty - (oldDemand.get(key)?.qty ?? 0);
      if (extra <= 0) continue;
      const product = products.get(line.productId);
      const perSize = !!product && isSizeStocked(product);
      const result = perSize
        ? await Product.updateOne(
            {
              _id: line.productId,
              sizeStock: { $elemMatch: { size: line.size, stock: { $gte: extra } } },
            },
            { $inc: { "sizeStock.$.stock": -extra, stock: -extra } },
          )
        : await Product.updateOne(
            { _id: line.productId, stock: { $gte: extra }, ...LEGACY_STOCK_FILTER },
            { $inc: { stock: -extra } },
          );
      if (result.matchedCount !== 1) {
        const name = product?.name ?? "A product";
        throw new AppError(
          409,
          "OUT_OF_STOCK",
          perSize
            ? `${name} in size ${line.size} does not have enough stock`
            : `${name} does not have enough stock`,
        );
      }
      taken.push({ ...line, qty: extra });
    }
  } catch (error) {
    await addStock(taken);
    throw error;
  }
  const returned: StockLine[] = [];
  for (const [key, line] of oldDemand) {
    const less = line.qty - (newDemand.get(key)?.qty ?? 0);
    if (less > 0) returned.push({ ...line, qty: less });
  }
  return { taken, returned };
}

async function logMovements(order: OrderDoc, moves: StockMoves): Promise<void> {
  try {
    const names = new Map(order.items.map((i) => [i.productId, i.name]));
    const ids = [...new Set([...moves.taken, ...moves.returned].map((l) => l.productId))];
    const perSizeIds = new Set(
      (
        await Product.find({ _id: { $in: ids }, sizeStock: { $ne: [] } })
          .select("_id")
          .lean<{ _id: unknown }[]>()
      ).map((p) => String(p._id)),
    );
    const row = (line: StockLine, type: "sale" | "cancel", delta: number) => ({
      productId: line.productId,
      productName: names.get(line.productId) ?? "Product",
      size: perSizeIds.has(line.productId) ? line.size : undefined,
      type,
      delta,
      orderId: String(order._id),
    });
    await recordMovements([
      ...moves.taken.map((l) => row(l, "sale", -l.qty)),
      ...moves.returned.map((l) => row(l, "cancel", l.qty)),
    ]);
  } catch (error) {
    logger.error("Could not log the stock movements of an order edit", error);
  }
}

const ADDRESS_LABELS: [keyof IShippingAddress, string][] = [
  ["fullName", "Name"],
  ["phone", "Phone"],
  ["street", "Street"],
  ["city", "Area"],
  ["postalCode", "Postal code"],
  ["country", "Country"],
  ["email", "Email"],
  ["note", "Delivery note"],
];

function describeAddress(before: IShippingAddress, after: IShippingAddress): string[] {
  const lines: string[] = [];
  for (const [field, label] of ADDRESS_LABELS) {
    const a = before[field] ?? "";
    const b = after[field] ?? "";
    if (a === b) continue;
    lines.push(`${label}: ${a || "none"} → ${b || "none"}`);
  }
  return lines;
}

function describeItems(before: readonly IOrderItem[], after: readonly IOrderItem[]): string[] {
  const old = new Map(before.map((i) => [keyOf(i.productId, i.size), i]));
  const now = new Map(after.map((i) => [keyOf(i.productId, i.size), i]));
  const lines: string[] = [];
  for (const [key, item] of now) {
    const prev = old.get(key);
    const label = `${item.name} (${item.size})`;
    if (!prev) {
      lines.push(`Added ${label} × ${item.qty} at ${taka(item.price)}`);
      continue;
    }
    if (prev.qty !== item.qty) lines.push(`${label} quantity ${prev.qty} → ${item.qty}`);
    if (prev.price !== item.price) {
      lines.push(`${label} price ${taka(prev.price)} → ${taka(item.price)}`);
    }
  }
  for (const [key, item] of old) {
    if (!now.has(key)) lines.push(`Removed ${item.name} (${item.size})`);
  }
  return lines;
}

export async function editOrder(
  id: string,
  input: EditOrderInput,
  actorId?: string,
): Promise<AdminOrderView> {
  const order = await Order.findById(id);
  if (!order) throw new AppError(404, "NOT_FOUND", "Order not found");
  if (CLOSED.has(order.status)) {
    throw new AppError(
      409,
      "ORDER_NOT_EDITABLE",
      "This order is closed, so it can no longer be edited.",
    );
  }

  const built = input.items ? await buildItems(order, mergeWanted(input.items)) : undefined;
  const items = built?.items ?? order.items;
  const subtotalCents = items.reduce((sum, i) => sum + toCents(i.price) * i.qty, 0);
  const discountCents = Math.min(toCents(input.discount ?? order.discount), subtotalCents);
  const shippingCents = toCents(input.shipping ?? order.shipping);
  const totalCents = subtotalCents - discountCents + shippingCents;

  const changes: string[] = [];
  if (built) changes.push(...describeItems(order.items, built.items));
  if (input.shippingAddress) {
    const a = describeAddress(order.shippingAddress, input.shippingAddress as IShippingAddress);
    changes.push(...a);
  }
  if (discountCents !== toCents(order.discount)) {
    changes.push(`Discount ${taka(order.discount)} → ${taka(fromCents(discountCents))}`);
  }
  if (shippingCents !== toCents(order.shipping)) {
    changes.push(`Shipping ${taka(order.shipping)} → ${taka(fromCents(shippingCents))}`);
  }
  const totalChanged = totalCents !== toCents(order.total);
  if (totalChanged) {
    changes.push(`Total ${taka(order.total)} → ${taka(fromCents(totalCents))}`);
  }
  if (changes.length === 0) {
    throw new AppError(400, "NOTHING_CHANGED", "Nothing was changed on this order.");
  }
  if (totalChanged && !(await isSettledByHand(order.paymentMethod))) {
    throw new AppError(
      409,
      "ORDER_PAID_ONLINE",
      "This order is paid online, so its amount cannot change. You can still change the address and contact details.",
    );
  }

  const moves = built
    ? await takeExtraStock(order, built.items, built.products)
    : { taken: [], returned: [] };
  const set: Record<string, unknown> = {
    subtotal: fromCents(subtotalCents),
    discount: fromCents(discountCents),
    shipping: fromCents(shippingCents),
    total: fromCents(totalCents),
    ...(built ? { items: built.items } : {}),
    ...(input.shippingAddress ? { shippingAddress: input.shippingAddress } : {}),
    // The courier collects cash only on an unpaid order, so its amount follows the new total.
    ...(order.courier && order.paymentStatus !== "paid"
      ? { "courier.cod": fromCents(totalCents) }
      : {}),
  };
  // Conditional on the status we checked, so an edit never lands on an order that just closed.
  const updated = await Order.findOneAndUpdate(
    { _id: id, status: order.status },
    {
      $set: set,
      $push: { edits: { at: new Date(), changes, ...(actorId ? { by: actorId } : {}) } },
    },
    { returnDocument: "after" },
  );
  if (!updated) {
    await addStock(moves.taken);
    throw new AppError(
      409,
      "ORDER_NOT_EDITABLE",
      "This order changed while you were editing. Open it again.",
    );
  }
  await addStock(moves.returned);
  await logMovements(order, moves);
  return toAdminOrderView(updated);
}
