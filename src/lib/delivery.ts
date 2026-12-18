import "server-only";
import { randomUUID } from "node:crypto";
import type { mongo } from "mongoose";
import { cancelReservation } from "./inventory";
import { refundOrder, stripeClient } from "./stripePayment";
import User from "@/models/user.model";
import { nextStatus, type GroceryOrder, type StoreChange } from "./catalog";
import { normalizePhone } from "./profile";
import { StoreError, type Shopper } from "./store";

type DeliveryChange = Extract<StoreChange, {
  action: "approvePartner" | "assign" | "accept" | "decline" | "status" | "track";
}>;

function partnerId(value: string) {
  if (typeof value !== "string" || !/^[0-9a-f]{24}$/i.test(value)) {
    throw new StoreError("Select a delivery partner.");
  }
  return value.toLowerCase();
}

function requirePartner(db: Shopper) {
  if (!db.courier || !db.approved) throw new StoreError("Delivery partner approval required.", 403);
}

function checkUpdated(result: { matchedCount: number }) {
  if (!result.matchedCount) throw new StoreError("The delivery changed. Refresh and try again.", 409);
}

// Check the same assignment in the write as in the read. An admin reassigning
// an order and a courier accepting it must never update different assignments.
function sameAssignment(order: Pick<GroceryOrder, "partnerId" | "accepted">) {
  return order.partnerId
    ? { partnerId: order.partnerId, accepted: order.accepted }
    : { partnerId: { $exists: false } };
}

const clearChat = { chat: "", chatSession: "" } as const;
const unassign = { $unset: { partnerId: "", partnerName: "", accepted: "", tracking: "", ...clearChat } } as const;

async function assign(db: Shopper, id: string, target: string | null) {
  if (!db.admin) throw new StoreError("Admin access required.", 403);
  const order = await db.orders.findOne({ _id: id, status: "Packing" });
  if (!order) throw new StoreError("Only packing orders can be assigned.", 409);
  const filter = { _id: id, status: order.status, ...sameAssignment(order) };
  if (target === null) {
    checkUpdated(await db.orders.updateOne(filter, unassign));
    return;
  }
  const partner = await User.findOne({
    _id: partnerId(target), role: "deliveryBoy", deliveryApproved: true,
  }).select("name mobile").lean();
  if (!partner || !normalizePhone(partner.mobile)) throw new StoreError("Select an approved delivery partner.", 409);
  const assigned = partner._id.toString();
  if (order.partnerId === assigned) return;
  checkUpdated(await db.orders.updateOne(filter, {
    $set: { partnerId: assigned, partnerName: partner.name || "Delivery partner", accepted: false },
    $unset: { tracking: "", ...clearChat },
  }));
}

async function changeStatus(db: Shopper, id: string, status: GroceryOrder["status"]) {
  if (db.courier) requirePartner(db);
  const scope = db.admin ? {} : db.courier ? { partnerId: db.id, accepted: true } : { owner: db.id };
  const order = await db.orders.findOne({ _id: id, ...scope });
  if (!order || order.status === "Awaiting payment" || order.status === "Expired") throw new StoreError("Order unavailable.", 404);
  const next = nextStatus(order.status);
  const canCancel = db.admin || (!db.courier && order.status === "Placed");
  const canAdvance = db.admin || (db.courier && order.status !== "Placed");
  if (!next || (status === "Cancelled" ? !canCancel : !canAdvance || status !== next)) {
    throw new StoreError("This order cannot be changed that way.", 403);
  }
  if (status === "Out for delivery" && (!order.partnerId || !order.accepted)) {
    throw new StoreError("An assigned partner must accept the delivery first.", 409);
  }
  const refund = status === "Cancelled" && order.payment === "stripe";
  if (refund && (!order.stripe?.intent || stripeClient().live !== order.stripe.live)) {
    throw new StoreError("The store needs to check this payment before cancellation.", 409);
  }
  const save = async (session?: mongo.ClientSession) => {
    checkUpdated(await db.orders.updateOne(
      { _id: id, status: order.status, ...sameAssignment(order) },
      { $set: { status, ...(refund && { refund: "pending" as const, "stripe.retryAt": Date.now() + 60_000 }) },
        $unset: { tracking: "", ...(!nextStatus(status) && clearChat) } },
      { session },
    ));
  };
  if (status === "Cancelled" && order.reservedIds?.length) await cancelReservation(db, order, save);
  else await save();
  if (refund) {
    // A transport error doesn't undo the cancellation. The pending refund is retried on store refresh.
    await refundOrder(db, order).catch(() => console.warn("Stripe refund pending for order", id));
  }
}

export async function updateDelivery(db: Shopper, change: DeliveryChange) {
  if (change.action === "approvePartner") {
    if (!db.admin) throw new StoreError("Admin access required.", 403);
    const result = await User.updateOne(
      { _id: partnerId(change.partnerId), role: "deliveryBoy" },
      { $set: { deliveryApproved: true } },
    );
    if (!result.matchedCount) throw new StoreError("Partner unavailable.", 404);
    return;
  }

  const id = change.id;
  if (typeof id !== "string" || !id.trim() || id.length > 64) throw new StoreError("Invalid order ID.");
  if (change.action === "assign") return assign(db, id, change.partnerId);
  if (change.action === "status") return changeStatus(db, id, change.status);

  requirePartner(db);
  if (change.action === "track") {
    const filter = { _id: id, partnerId: db.id, accepted: true, status: "Out for delivery" } as const;
    if (change.point === null) {
      checkUpdated(await db.orders.updateOne(filter, { $unset: { tracking: "" }, $inc: { trackingRevision: 1 } }));
      return;
    }
    const { lat, lng, accuracy } = change.point ?? {};
    if (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lng) || Math.abs(lng) > 180 ||
        !Number.isFinite(accuracy) || accuracy < 0 || accuracy > 20_000_000) {
      throw new StoreError("Invalid delivery location.");
    }
    // Retain one fix, never a movement history. The server supplies the timestamp.
    checkUpdated(await db.orders.updateOne(filter, {
      $set: { tracking: { lat, lng, accuracy, updatedAt: Date.now() } },
      $inc: { trackingRevision: 1 },
    }));
    return;
  }

  checkUpdated(await db.orders.updateOne(
    { _id: id, status: "Packing", partnerId: db.id, accepted: false },
    change.action === "accept"
      ? { $set: { accepted: true, chatSession: randomUUID() }, $unset: { chat: "" } }
      : unassign,
  ));
}
