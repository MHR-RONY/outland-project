// Demonstrates: an append-only stock movement log that can never break the order or adjustment it records.
// Copied from the production source with only this header added. Not runnable on its own: the models, config and services around it are private.

// © 2026 Devstation IT (https://devstationit.com). All rights reserved.
// Author: Mhr Rony, CEO of Devstation IT (https://mhrrony.com).
import { logger } from "../../lib/logger";
import { StockMovement, type StockMovementType } from "../../models/StockMovement";

export interface MovementInput {
  productId: string;
  productName: string;
  sku?: string | undefined;
  size?: string | undefined;
  type: StockMovementType;
  delta: number;
  stockAfter?: number | undefined;
  orderId?: string | undefined;
  actorId?: string | undefined;
  note?: string | undefined;
}

// The log records what already happened to the stock, so a failure here is logged and never
// thrown: it must not undo or block an order or an adjustment that went through.
export async function recordMovements(entries: readonly MovementInput[]): Promise<void> {
  const real = entries.filter((e) => e.delta !== 0);
  if (real.length === 0) return;
  try {
    await StockMovement.insertMany(real);
  } catch (error) {
    logger.error("Stock movement log failed; the stock itself was already changed", error);
  }
}
