import { channel } from "node:diagnostics_channel";
import { getShopper, snapshot, StoreError } from "@/lib/store";
import { after } from "next/server";
import { applyChange } from "@/lib/storeChanges";
import { reconcilePayments } from "@/lib/stripePayment";

export const maxDuration = 180;

const headers = { "Cache-Control": "private, no-store" };

async function handle(request?: Request) {
  try {
    const shopper = await getShopper();
    let orderId: string | void = undefined;
    if (request) {
      if (request.headers.get("content-type")?.split(";")[0] !== "application/json" ||
          request.headers.get("sec-fetch-site") === "cross-site") throw new StoreError("Invalid request.", 403);
      if (Number(request.headers.get("content-length")) > 3_000_000) throw new StoreError("Photo too large.", 413);
      const change = await request.json().catch(() => null);
      orderId = await applyChange(shopper, change);
      if (change.action === "track" || change.action === "status") {
        // Wake only this order's sockets. Each viewer reads under their own session.
        channel("rapidcart:tracking").publish({ id: change.id, action: change.action });
      }
      if (change.action === "track") return Response.json({ ok: true }, { headers });
    }
    if (!request) after(() => reconcilePayments(shopper));
    const data = await snapshot(shopper);
    return Response.json(orderId ? { ...data, orderId } : data, { headers });
  } catch (error) {
    const failure = error instanceof StoreError ? error : new StoreError("Store unavailable. Please try again.", 503);
    return Response.json({ message: failure.message }, { status: failure.status, headers });
  }
}

export function GET() { return handle(); }
export function POST(request: Request) { return handle(request); }
