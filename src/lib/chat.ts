import "server-only";
import { createHash } from "node:crypto";
import User from "@/models/user.model";
import type { ChatMessage } from "./catalog";
import { StoreError, type OrderChat, type Shopper } from "./store";

type ChatAction = { text: string; requestId: string } | { readThrough: string };

export function parseChatAction(body: Record<string, unknown>): ChatAction {
  if ("readThrough" in body) {
    if ("text" in body || "requestId" in body || typeof body.readThrough !== "string" ||
        !/^[0-9a-f]{64}$/.test(body.readThrough)) throw new StoreError("Invalid read receipt.");
    return { readThrough: body.readThrough };
  }
  if (typeof body.requestId !== "string" || !/^(?:[0-9a-f]{36}|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i.test(body.requestId)) {
    throw new StoreError("Invalid message ID.");
  }
  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (!text || text.length > 500 || /[\p{Cc}]/u.test(text.replace(/[\n\r\t]/g, ""))) {
    throw new StoreError("Send a message between 1 and 500 characters.");
  }
  return { text, requestId: body.requestId };
}

function editChat(chat: OrderChat, action: ChatAction, courier: boolean, session: string) {
  if ("readThrough" in action) {
    const index = chat.messages.findIndex(message => message.id === action.readThrough);
    if (index < 0) throw new StoreError("This conversation changed. Please reopen chat.", 409);
    // A late receipt from an older tab must never mark newer messages read or revive old badges.
    const field = courier ? "courierUnread" : "customerUnread";
    const remaining = chat.messages.slice(index + 1).filter(message => message.fromCourier !== courier).length;
    if (remaining >= chat[field]) return false;
    chat[field] = remaining;
    return true;
  }

  const id = createHash("sha256").update([session, courier, action.requestId].join("/")).digest("hex");
  const existing = chat.messages.find(message => message.id === id);
  if (existing) {
    if (existing.text !== action.text) throw new StoreError("Use a new ID for a different message.", 409);
    return false;
  }
  if (chat.messages.length >= 200) throw new StoreError("This chat has reached its 200-message limit.", 429);
  const sentAt = Date.now();
  const recent = chat.messages.filter(message => message.fromCourier === courier && sentAt - message.sentAt < 60_000);
  if (recent.length >= 12) throw new StoreError("Please wait a minute before sending more messages.", 429);
  chat.messages.push({ id, text: action.text, fromCourier: courier, sentAt });
  chat[courier ? "customerUnread" : "courierUnread"]++;
  return true;
}

export async function deliveryChat(db: Shopper, id: unknown, session: unknown, action?: ChatAction): Promise<ChatMessage[]> {
  if (db.admin || (db.courier && !db.approved)) throw new StoreError("Chat is unavailable.", 403);
  if (typeof id !== "string" || !id.trim() || id.length > 64) throw new StoreError("Invalid order ID.");
  const filter = {
    _id: id, accepted: true, status: { $in: ["Packing", "Out for delivery"] as const },
    ...(db.courier ? { partnerId: db.id } : { owner: db.id }),
  };
  const closed = new StoreError("This delivery chat is closed.", 404);
  let thread = session;
  for (let attempt = 0; attempt < 5; attempt++) {
    const order = await db.orders.findOne(filter, {
      projection: { partnerId: 1, chatSession: 1, chat: 1 },
    });
    if (!order?.partnerId) throw closed;
    const current = order.chatSession ?? id;
    thread ??= current;
    if (thread !== current) throw closed;
    if (!db.courier && !await User.exists({ _id: order.partnerId, role: "deliveryBoy", deliveryApproved: true })) {
      throw closed;
    }

    const chat: OrderChat = order.chat ?? { revision: 0, messages: [], customerUnread: 0, courierUnread: 0 };
    if (action && editChat(chat, action, db.courier, current)) {
      // Retry concurrent sends and read receipts, but never write across an assignment change.
      const result = await db.orders.updateOne({
        ...filter, partnerId: order.partnerId, chatSession: order.chatSession ?? { $exists: false },
        "chat.revision": chat.revision || { $exists: false },
      }, { $set: { chat: { ...chat, revision: chat.revision + 1 } } });
      if (!result.matchedCount) continue;
    }
    return chat.messages.map(({ id, text, fromCourier, sentAt }) => ({ id, text, sentAt, mine: fromCourier === db.courier }));
  }
  throw new StoreError("Chat is busy. Please try again.", 409);
}
