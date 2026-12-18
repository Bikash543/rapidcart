import "server-only";
import { StoreError } from "./store";

export const headers = { "Cache-Control": "private, no-store" };

export async function readPaymentBody(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json" ||
      request.headers.get("sec-fetch-site") === "cross-site") throw new StoreError("Invalid request.", 403);
  if (Number(request.headers.get("content-length")) > 16000) throw new StoreError("Request too large.", 413);
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new StoreError("Invalid checkout.");
  return body;
}

export function paymentError(error: unknown) {
  const failure = error instanceof StoreError ? error :
    new StoreError("Couldn’t confirm card payment. Check your cart and orders before trying again.", 503);
  return Response.json({ message: failure.message }, { headers, status: failure.status });
}
