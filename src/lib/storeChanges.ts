import "server-only";
import { createHash } from "node:crypto";
import { after } from "next/server";
import { mongo } from "mongoose";
import { isCategory, MAX_STOCK, OTHER_CATEGORY, photoUrl, type Product, type StoreChange } from "./catalog";
import { getCatalog, StoreError, type Shopper, type StoredOrder, type Catalog } from "./store";
import { updateDelivery } from "./delivery";
import { existingOrder, placeOrder } from "./inventory";
import { generatePhoto, uploadPhoto } from "./productPhoto";

function validNumber(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
}

function clean(value: unknown, max: number, label: string) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max) {
    throw new StoreError("Enter a valid " + label + ".");
  }
  return value.trim();
}

function conflict(): never {
  throw new StoreError("The store changed. Review the latest details and try again.", 409);
}

type OrderRequest = Omit<Extract<StoreChange, { action: "order" }>, "action">;

export function orderId(owner: string, requestId: string, card = false) {
  if (typeof requestId !== "string" || !/^[a-f0-9-]{36}$/i.test(requestId)) throw new StoreError("Invalid order.");
  return createHash("sha256").update(owner + (card ? "/stripe/" : "/") + requestId).digest("hex");
}

// Both payment methods use the same authoritative catalog, quantities and delivery details.
export function quoteOrder(db: Shopper, catalog: Catalog, change: OrderRequest, id: string): StoredOrder {
  const { items } = change;
  const byId = new Map(catalog.products.filter(p => !p.unavailable).map(p => [p.id, p]));
  if (change.version !== catalog.version) conflict();
  const address = clean(change.address, 180, "delivery address");
  if (address.length < 4 || !Array.isArray(items) || !items.length || items.length > 100 ||
      new Set(items.map(item => item?.id)).size !== items.length) {
    throw new StoreError("Check the delivery address and your cart.");
  }
  // Use server prices and preserve a snapshot even if groceries are later edited or deleted.
  const reservedIds: number[] = [];
  const lines = items.map(item => {
    const product = byId.get(item?.id);
    if (!product || !validNumber(item?.quantity, 1, 99)) throw new StoreError("Update your cart and retry.", 409);
    if (product.stock !== undefined) reservedIds.push(product.id);
    return {
      id: product.id, name: product.name, size: product.size, price: product.price, quantity: item.quantity,
      ...(product.stockGeneration !== undefined && { stockGeneration: product.stockGeneration }),
    };
  });
  const total = lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
  return {
    _id: id, id, owner: db.id, customer: db.name, phone: db.phone, address, placed: Date.now(),
    status: "Placed", items: lines, total, minutes: catalog.minutes,
    ...(reservedIds.length && { reservedIds }),
  };
}

export async function applyChange(db: Shopper, change: StoreChange) {
  if (!change || typeof change !== "object") throw new StoreError("Missing request.");
  switch (change.action) {
    case "status":
    case "approvePartner":
    case "assign":
    case "accept":
    case "decline":
    case "track":
      return updateDelivery(db, change);
  }
  if (db.courier) throw new StoreError("A shopper account is required.", 403);
  const catalog = await getCatalog(db);
  const available = catalog.products.filter(p => !p.unavailable);
  const byId = new Map(available.map(p => [p.id, p]));

  if (change.action === "favorite" || change.action === "import") {
    const ids = change.action === "import" ? change.ids : [change.id];
    if (!Array.isArray(ids) || ids.length > 1000 || ids.some(id => !Number.isSafeInteger(id))) {
      throw new StoreError("Invalid favorites.");
    }
    const valid = ids.filter(id => byId.has(id));
    if (change.action === "favorite" && (!valid.length || typeof change.save !== "boolean")) {
      throw new StoreError("This grocery is unavailable.", 409);
    }
    if (change.action === "favorite" && !change.save) {
      await db.favorites.updateOne({ _id: db.id }, { $pull: { ids: change.id } });
    } else if (valid.length) {
      await db.favorites.updateOne({ _id: db.id }, { $addToSet: { ids: { $each: valid } } }, { upsert: true });
    }
    return;
  }

  if (change.action === "order") {
    const id = orderId(db.id, change.requestId);
    if (await existingOrder(db, id, change)) return id;
    if (await db.orders.findOne({ owner: db.id, status: "Awaiting payment" }, { projection: { _id: 1 } })) {
      throw new StoreError("Review the open card checkout in your cart first.", 409);
    }
    await placeOrder(db, quoteOrder(db, catalog, change, id), catalog.version);
    return id;
  }

  if (!db.admin) throw new StoreError("Admin access required.", 403);
  if (change.version !== catalog.version) conflict();
  if (change.action === "product" || change.action === "delete") {
    const id = change.action === "product" ? change.product?.id : change.id;
    if (catalog.products.find(p => p.id === id)?.stock !== change.expectedStock) {
      throw new StoreError("Stock changed. Reopen this grocery to review the latest quantity.", 409);
    }
  }
  let pending: Product | undefined;
  switch (change.action) {
    case "delivery":
      if (!validNumber(change.minutes, 1, 1440)) throw new StoreError("Enter 1 to 1440 minutes.");
      catalog.minutes = change.minutes;
      break;
    case "delete":
      if (!catalog.products.some(p => p.id === change.id)) throw new StoreError("Grocery not found.", 404);
      catalog.products = catalog.products.filter(p => p.id !== change.id);
      break;
    case "product": {
      const p = change.product;
      const category = p?.category ?? OTHER_CATEGORY;
      if (!p || typeof change.generate !== "boolean" || !validNumber(p.price, 1, 1_000_000) ||
          (p.original !== undefined && !validNumber(p.original, p.price, 1_000_000)) ||
          !isCategory(category) || typeof p.unavailable !== "boolean") {
        throw new StoreError("Check the category, price and availability. Previous price cannot be lower than the current price.");
      }
      const previous = catalog.products.find(item => item.id === p.id);
      if (!previous && p.id !== -1) throw new StoreError("Grocery not found.", 404);
      const product: Product = {
        id: previous?.id ?? catalog.nextId++, name: clean(p.name, 80, "grocery name"),
        size: clean(p.size, 40, "unit"), price: p.price, category, unavailable: p.unavailable,
      };
      if (p.stock !== undefined) {
        if (!validNumber(p.stock, 0, MAX_STOCK)) throw new StoreError("Enter a whole stock count from 0 to 999999.");
        product.stock = p.stock;
        // Restocking or changing a price keeps existing reservations valid.
        // A replacement pack or re-enabled tracking starts a separate count.
        if (previous && (previous.stock === undefined || previous.name !== product.name || previous.size !== product.size)) {
          product.stockGeneration = catalog.version + 1;
        } else if (previous?.stockGeneration !== undefined) {
          product.stockGeneration = previous.stockGeneration;
        }
      }
      if (p.original && p.original > p.price) product.original = p.original;
      if (change.imageUrl != null) {
        const link = photoUrl(change.imageUrl);
        if (!link || change.upload || change.generate) throw new StoreError("Provide a single HTTPS photo link.");
        product.image = link;
      } else if (change.upload) {
        product.image = await uploadPhoto(db, change.upload);
      } else if (change.generate || !previous) {
        if (previous?.image && change.imageUrl !== null) product.image = previous.image;
        if (process.env.OPENAI_API_KEY?.trim()) {
          product.photoJob = Date.now();
          pending = product;
        }
      } else if (change.imageUrl !== null) {
        if (previous.image) product.image = previous.image;
        if (previous.photoJob && previous.name === product.name) product.photoJob = previous.photoJob;
        if (previous.photoFailed) product.photoFailed = true;
      }
      if (previous) catalog.products = catalog.products.map(item => item.id === p.id ? product : item);
      else catalog.products.unshift(product);
      break;
    }
    default:
      throw new StoreError("Unknown store operation.");
  }

  const version = catalog.version++;
  try {
    // A sale or cancellation during this save must not be overwritten by the earlier catalog snapshot.
    const stockRevision = catalog.stockRevision ?? { $exists: false };
    const result = await db.catalogs.replaceOne({ _id: "store", version, stockRevision }, catalog, { upsert: version === 0 });
    if (!result.matchedCount && !result.upsertedCount) conflict();
  } catch (error) {
    if (error instanceof mongo.MongoServerError && error.code === 11000) conflict();
    throw error;
  }
  if (pending?.photoJob) {
    const { id, name, photoJob } = pending;
    after(() => generatePhoto(db, id, name, photoJob));
  }
}
