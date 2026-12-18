import "server-only";
import type { WebSocket } from "ws";
import type { mongo } from "mongoose";
import { loadShopper, StoreError } from "./store";
import { readTracking } from "./tracking";
import { updateDelivery } from "./delivery";

// Vercel can place the courier and customer on different machines. MongoDB
// signals changes across instances. No order data is relayed directly from a frame.
export function serveTracking(socket: WebSocket, userId: string) {
  let orderId = "";
  let mode: "watch" | "share";
  let stream: Pick<mongo.ChangeStream, "close"> | undefined;
  let ready = false;
  let busy = false;
  let dirty = false;
  let writing = false;
  let lastWrite = 0;
  let alive = true;
  const join = setTimeout(() => socket.close(1008), 15000);
  const heartbeat = setInterval(() => {
    if (!alive || socket.readyState !== socket.OPEN) return socket.terminate();
    alive = false;
    socket.ping();
    if (ready) void refresh();
  }, 20000);

  socket.on("pong", () => { alive = true; });
  socket.on("error", () => socket.terminate());
  socket.once("close", () => {
    clearInterval(heartbeat);
    clearTimeout(join);
    void stream?.close().catch(() => {});
  });

  function failure(error: unknown) {
    socket.close(error instanceof StoreError && error.status < 500 ? 4403 : 1013);
  }

  async function refresh() {
    if (busy) { dirty = true; return; }
    busy = true;
    try {
      do {
        dirty = false;
        const db = await loadShopper(userId);
        const current = await readTracking(db, orderId);
        if (socket.readyState !== socket.OPEN) return;
        if (mode !== current.mode) return socket.close(4403);
        if (!ready && mode === "watch") {
          // Only the order key comes through this stream. Permissions and the
          // current location are read again, including on cancellation or clear.
          const changes = db.orders.watch([
            { $match: { "documentKey._id": orderId } },
            { $project: { _id: 1, documentKey: 1 } },
          ]);
          stream = changes;
          changes.on("error", () => socket.close(1013));
          changes.on("change", () => void refresh());
          // Reconcile the gap between the initial read and opening the stream.
          changes.once("init", () => void refresh());
        }
        if (socket.bufferedAmount > 16384) return socket.close(1013);
        if (!ready || mode === "watch") {
          socket.send(JSON.stringify({ type: ready ? "location" : "ready", ...current }));
        }
        ready = true;
        clearTimeout(join);
      } while (dirty && socket.readyState === socket.OPEN);
    } catch (error) {
      failure(error);
    } finally {
      busy = false;
    }
  }

  socket.on("message", async (bytes, binary) => {
    if (socket.readyState !== socket.OPEN) return;
    let message;
    try { message = JSON.parse(bytes.toString()); } catch { return socket.close(1007); }
    if (binary || !message) return socket.close(1008);
    if (!orderId) {
      if (typeof message.id !== "string" || !/^[a-f0-9]{64}$/.test(message.id) ||
          !["watch", "share"].includes(message.type)) return socket.close(1008);
      orderId = message.id;
      mode = message.type;
      return refresh();
    }
    if (!ready || mode !== "share" || message.type !== "point" || !message.point ||
        writing || Date.now() - lastWrite < 500) return socket.close(1008);
    writing = true;
    lastWrite = Date.now();
    try {
      await updateDelivery(await loadShopper(userId), { action: "track", id: orderId, point: message.point });
      if (socket.readyState === socket.OPEN) socket.send('{"type":"ack"}');
    } catch (error) {
      failure(error);
    } finally {
      writing = false;
    }
  });
}
