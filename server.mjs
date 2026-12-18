import { createServer } from "node:http";
import { channel } from "node:diagnostics_channel";
import { parseArgs } from "node:util";
import { WebSocketServer, WebSocket } from "ws";

const { values } = parseArgs({ options: {
  dev: { type: "boolean" },
  port: { type: "string", short: "p" },
  hostname: { type: "string", short: "H" },
} });
const dev = !!values.dev;
const port = Number(values.port || process.env.PORT || 3000);
const hostname = values.hostname || "0.0.0.0";
process.env.NODE_ENV = dev ? "development" : "production";
const { default: next } = await import("next");
// Keep a wildcard bind address out of OAuth callbacks and generated links.
const appHost = hostname === "0.0.0.0" || hostname === "::" ? "localhost" : hostname;
const app = next({ dev, hostname: appHost, port, turbopack: dev });
await app.prepare();
const handle = app.getRequestHandler();
const server = createServer((req, res) => handle(req, res));
const sockets = new WebSocketServer({ noServer: true, maxPayload: 1024, perMessageDeflate: false });
const rooms = new Map();

// Only forward cookies to this process. Never build this URL from a request header.
const local = hostname === "0.0.0.0" ? "127.0.0.1" : hostname === "::" ? "::1" : hostname;
const store = "http://" + (local.includes(":") ? "[" + local + "]" : local) + ":" + port + "/api/store";

server.on("upgrade", (req, socket, head) => {
  if (req.url !== "/live-delivery") return; // Next.js handles its own Fast Refresh upgrades.
  const protocol = req.socket.encrypted || req.headers["x-forwarded-proto"] === "https" ? "https" : "http";
  const expectedOrigin = protocol + "://" + req.headers.host;
  if (!req.headers.cookie || req.headers.origin !== expectedOrigin) {
    socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
    return;
  }
  sockets.handleUpgrade(req, socket, head, ws => {
    listen(ws, { cookie: req.headers.cookie, "x-forwarded-proto": protocol });
  });
});

// The API publishes an order ID only after an authorized database write.
// Re-check each recipient's session and filter before forwarding the saved fix.
channel("rapidcart:tracking").subscribe(({ id, action }) => {
  rooms.get(id)?.forEach(peer => {
    if (peer.mode === "watch" || action === "status") void peer.refresh();
  });
});

function listen(ws, headers) {
  let id;
  let mode;
  let ready = false;
  let reading = false;
  let dirty = false;
  let writing = false;
  let lastWrite = 0;
  let alive = true;
  const joinTimeout = setTimeout(() => ws.close(1008), 15000);
  const heartbeat = setInterval(() => {
    if (!alive || ws.readyState !== WebSocket.OPEN) return ws.terminate();
    alive = false;
    ws.ping();
    if (ready) void refresh();
  }, 25000);
  const peer = { refresh, get mode() { return mode; } };

  ws.on("pong", () => { alive = true; });
  ws.on("error", () => ws.terminate());
  ws.on("close", () => {
    clearInterval(heartbeat);
    clearTimeout(joinTimeout);
    const room = rooms.get(id);
    room?.delete(peer);
    if (room?.size === 0) rooms.delete(id);
  });

  function send(data) {
    if (ws.readyState !== WebSocket.OPEN) return;
    if (ws.bufferedAmount > 16384) return ws.close(1013);
    ws.send(JSON.stringify(data));
  }

  async function request(url, body) {
    const response = await fetch(url, {
      method: body ? "POST" : "GET", redirect: "error", signal: AbortSignal.timeout(10000),
      headers: { ...headers, "content-type": "application/json" },
      body: body && JSON.stringify(body),
    });
    if (!response.ok) {
      await response.body?.cancel();
      ws.close(response.status < 500 ? 4403 : 1013);
      return;
    }
    return response.json();
  }

  async function refresh() {
    if (reading) { dirty = true; return; }
    reading = true;
    try {
      do {
        dirty = false;
        const data = await request(store + "/tracking?id=" + id);
        if (!data || ws.readyState !== WebSocket.OPEN) return;
        if (data.mode !== mode) return ws.close(4403);
        if (!ready || mode === "watch") {
          send({ type: ready ? "location" : "ready", point: data.point, revision: data.revision });
        }
        ready = true;
        clearTimeout(joinTimeout);
      } while (dirty);
    } catch {
      ws.close(1013);
    } finally {
      reading = false;
    }
  }

  ws.on("message", async (bytes, binary) => {
    let msg;
    try { msg = JSON.parse(bytes.toString()); } catch { return ws.close(1007); }
    if (binary || !msg) return ws.close(1008);
    if (ws.readyState !== WebSocket.OPEN) return;
    if (!id) {
      if (!["watch", "share"].includes(msg.type) || typeof msg.id !== "string" ||
          !/^[0-9a-f]{64}$/.test(msg.id)) return ws.close(1008);
      id = msg.id;
      mode = msg.type;
      if (!rooms.has(id)) rooms.set(id, new Set());
      rooms.get(id).add(peer);
      return refresh();
    }
    if (!ready || mode !== "share" || msg.type !== "point" || !msg.point ||
        writing || Date.now() - lastWrite < 500) return ws.close(1008);
    writing = true;
    lastWrite = Date.now();
    try {
      const result = await request(store, { action: "track", id, point: msg.point });
      if (result?.ok) send({ type: "ack" });
    } catch {
      ws.close(1013);
    } finally {
      writing = false;
    }
  });
}

server.listen(port, hostname, () => {
  console.log("RapidCart ready at http://" + (hostname === "0.0.0.0" ? "localhost" : hostname) + ":" + port);
});
