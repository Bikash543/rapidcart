import { getShopper, StoreError } from "@/lib/store";

const headers = { "Cache-Control": "private, no-store" };
const pageSize = 8;

export async function GET(request: Request) {
  try {
    const db = await getShopper();
    if (db.admin || db.courier) throw new StoreError("Customer access required.", 403);

    const params = new URL(request.url).searchParams;
    const status = params.get("status");
    const term = (params.get("q") ?? "").trim();
    const cursor = params.get("before");
    if ((status && status !== "Delivered" && status !== "Cancelled") || term.length > 80 ||
        (cursor !== null && !/^\d{1,15}\.[a-f0-9]{64}$/.test(cursor))) {
      throw new StoreError("Check the order search.");
    }

    // Break timestamp ties by order ID so a new order can't shift an older page.
    const [time, id] = cursor?.split(".") ?? [];
    const text = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const results = await db.orders.find({
      owner: db.id,
      status: status === "Delivered" || status === "Cancelled" ? status : { $in: ["Delivered", "Cancelled"] },
      ...(term && { $or: [
        { "items.name": { $regex: text, $options: "i" } },
        { _id: { $regex: "^" + text.replace(/^#/, ""), $options: "i" } },
      ] }),
      ...(cursor && { $and: [{ $or: [
        { placed: { $lt: Number(time) } },
        { placed: Number(time), _id: { $lt: id } },
      ] }] }),
    }, {
      projection: { _id: 0, id: 1, status: 1, placed: 1, total: 1, address: 1, payment: 1, refund: 1,
        "items.id": 1, "items.name": 1, "items.size": 1, "items.price": 1, "items.quantity": 1 },
      maxTimeMS: 5000,
    }).sort({ placed: -1, _id: -1 }).limit(pageSize + 1).toArray();

    const orders = results.slice(0, pageSize);
    const last = orders.at(-1);
    const before = last && results.length > pageSize ? last.placed + "." + last.id : null;
    return Response.json({ orders, before }, { headers });
  } catch (error) {
    const failure = error instanceof StoreError ? error : new StoreError("Unable to load your orders. Please try again.", 503);
    return Response.json({ message: failure.message }, { status: failure.status, headers });
  }
}
