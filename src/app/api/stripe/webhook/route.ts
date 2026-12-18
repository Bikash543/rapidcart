import type Stripe from "stripe";
import { collections } from "@/lib/store";
import { checkPayment, recordRefund, stripeClient } from "@/lib/stripePayment";

export async function POST(request: Request) {
  let client;
  try { client = stripeClient(); } catch { return new Response("Stripe unavailable", { status: 503 }); }
  const signature = request.headers.get("stripe-signature");
  if (!signature) return new Response("Signature required", { status: 400 });
  let event: Stripe.Event;
  try {
    event = client.api.webhooks.constructEvent(await request.text(), signature, client.webhook);
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }
  if (event.livemode !== client.live) return new Response("Wrong payment mode", { status: 400 });
  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded":
      case "checkout.session.expired": {
        const session = event.data.object;
        const id = session.metadata?.rapidcartOrder;
        if (!id) break; // Ignore Checkout Sessions for other applications sharing this account.
        const db = await collections();
        const order = await db.orders.findOne({ _id: id, payment: "stripe" });
        if (!order || order.stripe?.sessionId !== session.id) break;
        if (order.status === "Awaiting payment") await checkPayment(db, order);
        break;
      }
      case "refund.created":
      case "refund.updated":
      case "refund.failed": {
        const refund = event.data.object;
        if (refund.metadata?.rapidcartOrder) {
          // Fetch the latest status because webhook events can arrive out of order.
          await recordRefund(await collections(), await client.api.refunds.retrieve(refund.id));
        }
        break;
      }
    }
    return Response.json({ received: true });
  } catch {
    // Acknowledge only after the durable write. Stripe can retry transient failures.
    return new Response("Payment update pending", { status: 500 });
  }
}
