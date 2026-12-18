import { getShopper, StoreError } from "@/lib/store";
import { checkPayment } from "@/lib/stripePayment";
import { headers, paymentError, readPaymentBody } from "@/lib/paymentRequest";

export async function POST(request: Request) {
  try {
    const db = await getShopper();
    const { id, cancel } = await readPaymentBody(request);
    if (db.courier || typeof id !== "string" || !/^[a-f0-9]{64}$/.test(id)) throw new StoreError("Checkout unavailable.", 404);
    const order = await db.orders.findOne({ _id: id, owner: db.id, payment: "stripe" });
    if (!order) throw new StoreError("Checkout unavailable.", 404);
    const result = await checkPayment(db, order, cancel === true);
    return Response.json({ ...result, ...(result.expired && db.admin && { admin: true }) }, { headers });
  } catch (error) { return paymentError(error); }
}
