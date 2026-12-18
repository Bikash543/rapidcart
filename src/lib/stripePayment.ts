import "server-only";
import Stripe from "stripe";
import type { mongo } from "mongoose";
import { cancelReservation } from "./inventory";
import { StoreError, type Shopper, type StoredOrder } from "./store";
import { stripeSettings } from "./stripeSettings";

type Database = Pick<Shopper, "client" | "orders" | "catalogs">;
type Session = Stripe.Checkout.Session;

export function stripeClient() {
  const settings = stripeSettings();
  if (!settings) throw new StoreError("Card payments are unavailable. Please use cash on delivery.", 503);
  return { ...settings, api: new Stripe(settings.key, { timeout: 8000, maxNetworkRetries: 1 }) };
}

export type CheckoutResult = { orderId: string; url?: string; expired?: boolean; processing?: boolean };

async function release(db: Database, order: StoredOrder) {
  const expire = async (session?: mongo.ClientSession) => {
    const result = await db.orders.updateOne({
      _id: order.id, status: "Awaiting payment", "stripe.sessionId": order.stripe?.sessionId ?? { $exists: false },
    }, {
      $set: { status: "Expired" },
      $unset: { address: "", phone: "", customer: "", items: "" },
    }, { session });
    if (!result.matchedCount) throw new StoreError("Checkout already updated. Please retry.", 409);
  };
  if (order.reservedIds?.length) await cancelReservation(db, order, expire);
  else await expire();
}

// A server-issued Checkout Session is bound to one immutable order. Never trust return URL parameters.
async function settleSession(db: Database, order: StoredOrder, session: Session): Promise<CheckoutResult> {
  const orderId = order.id;
  if (!order.stripe || session.id !== order.stripe.sessionId ||
      session.client_reference_id !== orderId || session.metadata?.rapidcartOrder !== orderId ||
      session.mode !== "payment" || session.livemode !== stripeSettings()?.live ||
      session.currency !== "npr" || session.amount_total !== order.total * 100) {
    throw new StoreError("Payment details did not match this checkout. Please contact the store.", 409);
  }
  if (order.status !== "Awaiting payment") return { orderId, expired: order.status === "Expired" };
  if (session.status === "expired" && session.payment_status === "unpaid") {
    await release(db, order);
    return { orderId, expired: true };
  }
  if (session.status === "open" && session.payment_status === "unpaid" && session.url) {
    return { orderId, url: session.url };
  }
  if (session.status !== "complete" || session.payment_status !== "paid") return { orderId, processing: true };
  const intent = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
  if (!intent) throw new StoreError("Missing payment reference.", 409);
  // The session return and webhooks can race. Only the first update can move the order into dispatch.
  const updated = await db.orders.updateOne({
    _id: orderId, status: "Awaiting payment", "stripe.sessionId": session.id,
  }, {
    $set: { status: "Placed", placed: Date.now(), "stripe.intent": intent },
  });
  if (!updated.matchedCount && !await db.orders.findOne({ _id: orderId, "stripe.intent": intent })) {
    throw new StoreError("Payment is being reconciled.", 409);
  }
  return { orderId };
}

async function openSession(db: Database, order: StoredOrder) {
  const { api, origin } = stripeClient();
  const id = order.id;
  if (!order.stripe) throw new StoreError("Checkout unavailable.", 404);
  const back = origin + "/payment/" + id;
  let session: Session;
  try {
    session = await api.checkout.sessions.create({
      mode: "payment",
      allowed_payment_method_types: ["card"],
      adaptive_pricing: { enabled: false },
      client_reference_id: id,
      metadata: { rapidcartOrder: id },
      payment_intent_data: { metadata: { rapidcartOrder: id } },
      success_url: back,
      cancel_url: back + "?cancel=1",
      expires_at: order.stripe.expiresAt,
      line_items: order.items.map(item => ({
        quantity: item.quantity,
        price_data: {
          currency: "npr", unit_amount: item.price * 100,
          product_data: { name: item.name + " (" + item.size + ")" },
        },
      })),
    }, { idempotencyKey: "rapidcart-checkout-" + id });
  } catch (error) {
    // No redirect is issued until the session ID is persisted. Ambiguous network errors can
    // be retried with identical parameters, without creating a second payment session.
    if (error instanceof Stripe.errors.StripeInvalidRequestError ||
        error instanceof Stripe.errors.StripeAuthenticationError ||
        error instanceof Stripe.errors.StripePermissionError) {
      await release(db, order);
      throw new StoreError("Stripe couldn’t start this payment. Reopen your cart or use cash on delivery.", 422);
    }
    throw error;
  }
  const saved = await db.orders.findOneAndUpdate({
    _id: id, status: "Awaiting payment",
    $or: [{ "stripe.sessionId": { $exists: false } }, { "stripe.sessionId": session.id }],
  }, { $set: { "stripe.sessionId": session.id } }, { returnDocument: "after" });
  if (!saved) throw new StoreError("Checkout changed. Review your orders.", 409);
  return settleSession(db, saved, session);
}

export async function checkPayment(db: Database, order: StoredOrder, cancel = false): Promise<CheckoutResult> {
  if (order.payment !== "stripe" || !order.stripe) throw new StoreError("Checkout unavailable.", 404);
  const orderId = order.id;
  if (order.status !== "Awaiting payment") return { orderId, expired: order.status === "Expired" };
  const { api, live } = stripeClient();
  if (order.stripe.live !== live) throw new StoreError("This payment uses another Stripe mode.", 409);
  const sessionId = order.stripe.sessionId;
  if (!sessionId) {
    if (cancel || order.stripe.expiresAt * 1000 <= Date.now()) {
      await release(db, order);
      return { orderId, expired: true };
    }
    return openSession(db, order);
  }
  let session = await api.checkout.sessions.retrieve(sessionId);
  if (cancel && session.status === "open") {
    // A payment can complete while the user is cancelling. Only a confirmed expiry releases stock.
    session = await api.checkout.sessions.expire(sessionId).catch(() => api.checkout.sessions.retrieve(sessionId));
  }
  return settleSession(db, order, session);
}

export async function recordRefund(db: Database, refund: Stripe.Refund) {
  const id = refund.metadata?.rapidcartOrder;
  const intent = typeof refund.payment_intent === "string" ? refund.payment_intent : refund.payment_intent?.id;
  if (!id || !intent || refund.currency !== "npr") return;
  const state = refund.status === "succeeded" ? "succeeded"
    : refund.status === "failed" || refund.status === "canceled" ? "failed" : "pending";
  await db.orders.updateOne({
    _id: id, "stripe.intent": intent, status: "Cancelled", payment: "stripe",
    total: refund.amount / 100, refund: { $ne: "succeeded" },
    $or: [{ "stripe.refundId": { $exists: false } }, { "stripe.refundId": refund.id }],
  }, { $set: { refund: state, "stripe.refundId": refund.id, "stripe.retryAt": Date.now() + 300_000 } });
}

// Refunds must happen outside the MongoDB transaction because the driver can repeat its callback.
export async function refundOrder(db: Database, order: StoredOrder) {
  if (!order.stripe?.intent) throw new StoreError("Missing Stripe payment reference.", 409);
  const { api, live } = stripeClient();
  if (order.stripe.live !== live) throw new StoreError("This refund uses another Stripe mode.", 409);
  const refund = order.stripe.refundId ? await api.refunds.retrieve(order.stripe.refundId)
    : await api.refunds.create({
      payment_intent: order.stripe.intent, amount: order.total * 100, metadata: { rapidcartOrder: order.id },
    }, { idempotencyKey: "rapidcart-refund-" + order.id });
  await recordRefund(db, refund);
}

// Webhooks are primary. An occasional store refresh also repairs missed expiries and refund responses.
let nextCheck = 0;
export async function reconcilePayments(db: Database) {
  const settings = stripeSettings();
  if (!settings || Date.now() < nextCheck) return;
  nextCheck = Date.now() + 60_000;
  const orders = await db.orders.find({
    payment: "stripe", "stripe.live": settings.live,
    $or: [
      { status: "Awaiting payment", "stripe.expiresAt": { $lte: Math.floor(Date.now() / 1000) } },
      { status: "Cancelled", refund: "pending", "stripe.retryAt": { $lte: Date.now() } },
    ],
  }).limit(10).toArray();
  await Promise.all(orders.map(async order => {
    try {
      if (order.status === "Cancelled") await refundOrder(db, order);
      else await checkPayment(db, order);
    } catch {
      console.warn("Stripe update pending for order", order.id);
    }
  }));
}
