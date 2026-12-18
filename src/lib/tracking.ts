import { StoreError, type Shopper } from "./store";

export async function readTracking(db: Shopper, id: string) {
  if (!/^[a-f0-9]{64}$/.test(id)) throw new StoreError("Invalid order.", 400);
  if (db.courier && !db.approved) throw new StoreError("Approval required.", 403);
  const scope = db.admin ? {} : db.courier ? { partnerId: db.id } : { owner: db.id };
  const order = await db.orders.findOne(
    { _id: id, status: "Out for delivery", accepted: true, ...scope },
    { projection: { partnerId: 1, tracking: 1, trackingRevision: 1 } },
  );
  if (!order?.partnerId) throw new StoreError("Delivery unavailable.", 404);
  const fix = order.tracking;
  return {
    mode: db.courier ? "share" : "watch",
    point: fix && Date.now() - fix.updatedAt < 90_000 ? fix : null,
    revision: order.trackingRevision ?? 0,
  };
}
