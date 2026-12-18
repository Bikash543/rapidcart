import "server-only";
import { mongo } from "mongoose";
import { MAX_STOCK, stockLimit, type StoreChange } from "./catalog";
import { StoreError, type Shopper, type StoredOrder } from "./store";

async function inTransaction(db: Inventory, work: (session: mongo.ClientSession) => Promise<void>) {
  try {
    await db.client.withSession(session => session.withTransaction(work));
  } catch (error) {
    if (error instanceof mongo.MongoServerError && (error.code === 20 || error.code === 263)) {
      throw new StoreError("Stock tracking requires MongoDB Atlas or a replica set. Contact the store.", 503);
    }
    throw error;
  }
}

type Inventory = Pick<Shopper, "client" | "catalogs" | "orders">;

// Read fresh counts on every transaction retry. Only catalog edits invalidate a price quote.
async function changeStock(db: Inventory, session: mongo.ClientSession, order: StoredOrder, quoteVersion?: number) {
  const catalog = await db.catalogs.findOne({ _id: "store" }, { session });
  const placing = quoteVersion !== undefined;
  if (!catalog || (placing && catalog.version !== quoteVersion)) {
    throw new StoreError("The catalog changed. Review your cart and try again.", 409);
  }

  const counts: Record<string, number> = {};
  for (const line of order.items) {
    if (!order.reservedIds?.includes(line.id)) continue;
    const index = catalog.products.findIndex(item => item.id === line.id);
    const product = catalog.products[index];
    // A grocery ID can be reused for a different pack or a new stock count.
    // Old orders have no generation, so compare the original pack details too.
    if (product?.stock === undefined || product.stockGeneration !== line.stockGeneration ||
        product.name !== line.name || product.size !== line.size || (placing && line.quantity > stockLimit(product))) {
      if (placing) throw new StoreError(`Not enough ${line.name} in stock. Review your cart.`, 409);
      continue;
    }
    counts[`products.${index}.stock`] = placing
      ? product.stock - line.quantity
      : Math.min(MAX_STOCK, product.stock + line.quantity);
  }

  if (Object.keys(counts).length) {
    await db.catalogs.updateOne({ _id: catalog._id }, {
      $set: counts, $inc: { stockRevision: 1 },
    }, { session });
  }
}

type OrderDetails = Pick<Extract<StoreChange, { action: "order" }>, "address" | "items">;

// A lost confirmation can be retried even if prices or stock have since changed.
// Never confirm a different address or basket under the same request ID.
export async function existingOrder(db: Shopper, id: string, request: OrderDetails, session?: mongo.ClientSession) {
  const saved = await db.orders.findOne({ _id: id, owner: db.id }, {
    projection: { address: 1, "items.id": 1, "items.quantity": 1 }, session,
  });
  if (!saved) return false;
  if (typeof request.address !== "string" || request.address.trim() !== saved.address ||
      !Array.isArray(request.items) || !Array.isArray(saved.items) || request.items.length !== saved.items.length ||
      saved.items.some((line, i) => request.items[i]?.id !== line.id || request.items[i]?.quantity !== line.quantity)) {
    throw new StoreError("This checkout was already submitted with different details. Check your orders before trying again.", 409);
  }
  return true;
}

export async function placeOrder(db: Shopper, order: StoredOrder, quoteVersion: number) {
  const save = async (session?: mongo.ClientSession) => {
    const result = await db.orders.updateOne(
      { _id: order._id }, { $setOnInsert: order }, { upsert: true, session },
    );
    if (!result.upsertedCount && !await existingOrder(db, order._id, order, session)) {
      throw new StoreError("Could not confirm this order. Check your orders and retry.", 409);
    }
    return result;
  };
  try {
    if (!order.reservedIds?.length) {
      await save();
      return;
    }
    await inTransaction(db, async session => {
      // If a retry sees an existing order, its stock was already reserved by the first request.
      const result = await save(session);
      if (result.upsertedCount) await changeStock(db, session, order, quoteVersion);
    });
  } catch (error) {
    // A simultaneous upsert can lose the unique ID race before seeing the winning insert.
    if (error instanceof mongo.MongoServerError && error.code === 11000 &&
        await existingOrder(db, order._id, order)) return;
    throw error;
  }
}

export async function cancelReservation(
  db: Inventory, order: StoredOrder, cancel: (session: mongo.ClientSession) => Promise<void>,
) {
  await inTransaction(db, async session => {
    // A conditional cancellation must succeed before any inventory can be credited.
    await cancel(session);
    await changeStock(db, session, order);
  });
}
