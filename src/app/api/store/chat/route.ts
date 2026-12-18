import { deliveryChat, parseChatAction } from "@/lib/chat";
import { getShopper, StoreError } from "@/lib/store";

const headers = { "Cache-Control": "private, no-store" };
const maxBytes = 4096;

async function readBody(request: Request): Promise<Record<string, unknown>> {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json" ||
      request.headers.get("sec-fetch-site") === "cross-site") throw new StoreError("Invalid request.", 403);
  if (!request.body) throw new StoreError("Missing chat message.");
  const reader = request.body.getReader();
  const data = new Uint8Array(maxBytes);
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if (size + value.byteLength > maxBytes) {
      await reader.cancel();
      throw new StoreError("Message too large.", 413);
    }
    data.set(value, size);
    size += value.byteLength;
  }
  const body = await new Response(data.subarray(0, size)).json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new StoreError("Invalid chat message.");
  return body;
}

async function handle(request: Request) {
  try {
    const shopper = await getShopper();
    const params = new URL(request.url).searchParams;
    const body = request.method === "POST" ? await readBody(request) : undefined;
    const messages = body
      ? await deliveryChat(shopper, body.id, body.session, parseChatAction(body))
      : await deliveryChat(shopper, params.get("id"), params.get("session"));
    return Response.json({ messages }, { headers });
  } catch (error) {
    const failure = error instanceof StoreError ? error : new StoreError("Unable to load chat. Please try again.", 503);
    return Response.json({ message: failure.message }, { status: failure.status, headers });
  }
}

export { handle as GET, handle as POST };
