import { mongo } from "mongoose";
import { placeOrder } from "@/lib/inventory";
import { getCatalog, getShopper, StoreError } from "@/lib/store";
import { orderId, quoteOrder } from "@/lib/storeChanges";
import { checkPayment, stripeClient } from "@/lib/stripePayment";
import { headers, paymentError, readPaymentBody } from "@/lib/paymentRequest";

export async function POST(request: Request) {
  try {
    const db = await getShopper();
    if (db.courier) throw new StoreError("A shopper account is required.", 403);
    const input = await readPaymentBody(request);
    const { origin, live } = stripeClient();
    if (request.headers.get("origin") && request.headers.get("origin") !== origin) {
      throw new StoreError("Please open the store at its configured checkout address.", 403);
    }
    const id = orderId(db.id, input.requestId, true);
    const filter = { _id: id, owner: db.id, payment: "stripe" as const };
    let order = await db.orders.findOne(filter);
    if (!order) {
      const catalog = await getCatalog(db);
      const quote = quoteOrder(db, catalog, input, id);
      if (quote.total * 100 > 99_999_999) throw new StoreError("This total exceeds the card payment limit.");
      // Even simultaneous checkouts from two tabs can hold only one basket per customer.
      await db.orders.createIndex({ owner: 1 }, {
        unique: true, partialFilterExpression: { status: "Awaiting payment" }, name: "one_card_checkout",
      });
      await placeOrder(db, {
        ...quote, status: "Awaiting payment", payment: "stripe",
        stripe: { live, expiresAt: Math.floor(Date.now() / 1000) + 31 * 60 },
      }, catalog.version);
      order = await db.orders.findOne(filter);
    }
    if (!order || order.status === "Expired") throw new StoreError("Checkout closed. Reopen your cart.", 409);
    if (typeof input.address !== "string" || input.address.trim() !== order.address || !Array.isArray(input.items) ||
        input.items.length !== order.items.length || order.items.some((line, i) =>
          input.items[i]?.id !== line.id || input.items[i]?.quantity !== line.quantity)) {
      throw new StoreError("This payment belongs to a different cart. Review your open checkout.", 409);
    }
    const result = await checkPayment(db, order);
    if (result.expired || result.processing) throw new StoreError("Review your payment in the cart.", 409);
    return Response.json(result, { headers });
  } catch (error) {
    if (error instanceof mongo.MongoServerError && error.code === 11000) {
      return paymentError(new StoreError("Review your existing card checkout in the cart first.", 409));
    }
    return paymentError(error);
  }
}
