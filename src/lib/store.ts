import "server-only";
import { mongo } from "mongoose";
import { auth } from "@/auth";
import User from "@/models/user.model";
import connectDb from "./db";
import { stripeSettings } from "./stripeSettings";
import { isRole, normalizePhone } from "./profile";
import { activeStatuses, initialProducts, isCategory, OTHER_CATEGORY, type Partner, type GroceryOrder, type Product, type StoreData } from "./catalog";

export class StoreError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

export type Catalog = {
  _id: string;
  version: number;
  stockRevision?: number; // Protect whole-catalog writes without expiring unrelated customer quotes.
  nextId: number;
  products: Product[];
  minutes: number;
};

// Embedded on the current assignment so messages and delivery permissions change atomically.
export type OrderChat = {
  revision: number;
  messages: { id: string; text: string; fromCourier: boolean; sentAt: number }[];
  customerUnread: number;
  courierUnread: number;
};

export type StoredOrder = Omit<GroceryOrder, "status"> & {
  status: GroceryOrder["status"] | "Awaiting payment" | "Expired";
  stripe?: {
    expiresAt: number;
    live: boolean;
    sessionId?: string;
    intent?: string;
    refundId?: string;
    retryAt?: number;
  };
  _id: string;
  owner: string;
  chat?: OrderChat;
  reservedIds?: number[]; // Only groceries whose stock was deducted at placement.
};

export async function collections() {
  const db = (await connectDb()).db!;
  return {
    client: db.client,
    catalogs: db.collection<Catalog>("catalogs"),
    orders: db.collection<StoredOrder>("orders"),
    favorites: db.collection<{ _id: string; ids: number[] }>("favorites"),
    photos: db.collection<{ _id: string; bytes: mongo.Binary }>("productPhotos"),
  };
}

export async function getShopper() {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) throw new StoreError("Please sign in again.", 401);
  return loadShopper(id);
}

// Socket callbacks have no HTTP request context. They use the ID from the
// authenticated handshake and reload current permissions for every operation.
export async function loadShopper(id: string) {
  const db = await collections();
  const user = await User.findById(id).select("name role mobile deliveryApproved").lean();
  const phone = normalizePhone(user?.mobile);
  if (!user || !isRole(user.role) || !phone) throw new StoreError("Finish your profile first.", 403);
  return {
    ...db, id, name: user.name || "Shopper", phone, admin: user.role === "admin",
    courier: user.role === "deliveryBoy", approved: user.deliveryApproved === true,
  };
}

export type Shopper = Awaited<ReturnType<typeof getShopper>>;

export async function getCatalog(db: Pick<Shopper, "catalogs">): Promise<Catalog> {
  return await db.catalogs.findOne({ _id: "store" }) ?? {
    _id: "store", version: 0, nextId: 16, products: [...initialProducts], minutes: 30,
  };
}

type Viewer = Pick<Shopper, "catalogs" | "favorites" | "orders" | "id" | "admin" | "courier" | "approved">;

async function partnerRoster(): Promise<Partner[]> {
  const users = await User.find({ role: "deliveryBoy" }).select("name mobile deliveryApproved").lean();
  return users.flatMap(user => {
    const phone = normalizePhone(user.mobile);
    return phone ? [{
      id: user._id.toString(), name: user.name || "Delivery partner", phone,
      approved: user.deliveryApproved === true,
    }] : [];
  });
}

async function visibleOrders(db: Viewer): Promise<GroceryOrder[]> {
  if (db.courier && !db.approved) return [];
  const scope = db.admin ? {} : db.courier ? { partnerId: db.id } : { owner: db.id };
  const projection = { "chat.messages": 0, stripe: 0 };
  const [active, past] = await Promise.all([
    db.orders.find({ ...scope, status: { $in: [...activeStatuses] } }, { projection }).sort({ placed: -1 }).toArray(),
    db.orders.find({ ...scope, status: { $in: ["Delivered", "Cancelled"] } }, { projection }).sort({ placed: -1 }).limit(8).toArray(),
  ]);
  const now = Date.now();
  return [...active, ...past].map(order => {
    const { id, status, customer, address, phone, placed, total, items, minutes,
      partnerId, partnerName, accepted, tracking } = order;
    // The queries above contain only committed orders. Keep private holds out of delivery views.
    if (status === "Awaiting payment" || status === "Expired") throw new Error("Unexpected checkout state.");
    // Only an accepted, active delivery needs the customer's contact information.
    const canContact = !db.courier || (accepted && (status === "Packing" || status === "Out for delivery"));
    const chatOpen = !db.admin && partnerId && accepted && (status === "Packing" || status === "Out for delivery");
    const live = status === "Out for delivery" && partnerId && accepted && tracking &&
      now - tracking.updatedAt < 90_000;
    return {
      id, status, placed, total, items, minutes, payment: order.payment, refund: order.refund,
      customer: canContact ? customer : "", address: canContact ? address : "", phone: canContact ? phone : "",
      ...(partnerId && { partnerName, accepted, ...(db.admin && { partnerId }) }),
      ...(status === "Out for delivery" && { trackingRevision: order.trackingRevision ?? 0 }),
      ...(live && { tracking }),
      ...(chatOpen && {
        // The order ID is a stable fallback for deliveries accepted before chat was released.
        chatSession: order.chatSession ?? id,
        chatUnread: (db.courier ? order.chat?.courierUnread : order.chat?.customerUnread) ?? 0,
      }),
    };
  });
}

export async function snapshot(db: Viewer): Promise<StoreData> {
  if (db.courier) {
    return {
      version: 0, products: [], minutes: 0, saved: [], orders: await visibleOrders(db),
      admin: false, courier: { approved: db.approved }, canGenerate: false,
    };
  }
  const stripe = stripeSettings();
  const [catalog, favorites, orders, partners, pending] = await Promise.all([
    getCatalog(db),
    db.favorites.findOne({ _id: db.id }),
    visibleOrders(db),
    db.admin ? partnerRoster() : undefined,
    db.orders.findOne({ owner: db.id, status: "Awaiting payment" }, { projection: { _id: 1 } }),
  ]);
  const products = db.admin ? catalog.products : catalog.products.filter(p => !p.unavailable);
  const ids = new Set(products.filter(p => !p.unavailable).map(p => p.id));
  return {
    products: products.map(item => {
      // Older entries may have no category or reference a category we no longer use.
      const p = isCategory(item.category) ? item : { ...item, category: OTHER_CATEGORY };
      if (!p.photoJob || Date.now() - p.photoJob < 180_000) return p;
      // A stopped background worker must not leave a permanent loading label.
      const copy = { ...p, photoFailed: true };
      delete copy.photoJob;
      return copy;
    }), version: catalog.version, minutes: catalog.minutes,
    saved: (favorites?.ids ?? []).filter(id => ids.has(id)),
    orders, admin: db.admin,
    ...(partners && { partners }),
    ...(stripe && { stripeCurrency: "NPR", stripeTest: !stripe.live }),
    ...(pending && { pendingCheckout: pending._id }),
    canGenerate: db.admin && !!process.env.OPENAI_API_KEY?.trim(),
  };
}
