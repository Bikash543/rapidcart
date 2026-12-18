import type { TrackingPoint } from "@/lib/catalog";

export type TrackingConnection = "connecting" | "live" | "fallback" | "ended";
type Callbacks = {
  onConnection?: (state: TrackingConnection) => void;
  onLocation?: (point: TrackingPoint | null, revision: number) => void;
};

// One connection is bound to one order and one role for its entire lifetime.
export function connectTracking(id: string, mode: "share" | "watch", callbacks: Callbacks) {
  let socket: WebSocket | undefined;
  let retry: number | undefined;
  let timeout: number | undefined;
  let attempts = 0;
  let stopped = false;
  let ready = false;
  let confirm: ((saved: boolean) => void) | undefined;

  function disconnected() {
    ready = false;
    window.clearTimeout(timeout);
    confirm?.(false);
    if (stopped) return;
    callbacks.onConnection?.("fallback");
    // Keep HTTP tracking available even if a proxy blocks upgrades for the whole trip.
    if (attempts < 5) retry = window.setTimeout(open, 1000 * 2 ** attempts++);
  }

  function open() {
    if (stopped || socket) return;
    window.clearTimeout(retry);
    const url = new URL(process.env.NEXT_PUBLIC_TRACKING_PATH || "/live-delivery", window.location.href);
    url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
    let client: WebSocket;
    try { client = new WebSocket(url); } catch { disconnected(); return; }
    socket = client;
    timeout = window.setTimeout(() => client.close(), 15000);
    client.onopen = () => client.send(JSON.stringify({ type: mode, id }));
    client.onmessage = event => {
      if (client !== socket) return;
      const message = JSON.parse(event.data);
      if (message.type === "ack") return confirm?.(true);
      if (message.type === "ready") {
        ready = true;
        window.clearTimeout(timeout);
        attempts = 0;
        callbacks.onConnection?.("live");
      }
      if (message.type === "ready" || message.type === "location") {
        callbacks.onLocation?.(message.point, message.revision);
      }
    };
    client.onclose = event => {
      if (client !== socket) return;
      socket = undefined;
      if (event.code === 4403) {
        close();
        callbacks.onConnection?.("ended");
      } else {
        disconnected();
      }
    };
  }

  function pause() {
    window.clearTimeout(retry);
    window.clearTimeout(timeout);
    socket?.close();
    socket = undefined;
    ready = false;
    confirm?.(false);
  }

  function close() {
    stopped = true;
    pause();
    window.removeEventListener("pagehide", pause);
    window.removeEventListener("pageshow", open);
    window.removeEventListener("online", open);
  }

  function sendPoint(point: Omit<TrackingPoint, "updatedAt">): Promise<boolean> {
    const client = socket;
    if (!ready || !client || client.readyState !== WebSocket.OPEN || confirm) return Promise.resolve(false);
    return new Promise(resolve => {
      const timer = window.setTimeout(() => {
        ready = false;
        client.close();
        confirm?.(false);
      }, 5000);
      confirm = saved => {
        window.clearTimeout(timer);
        confirm = undefined;
        resolve(saved);
      };
      client.send(JSON.stringify({ type: "point", point }));
    });
  }

  window.addEventListener("pagehide", pause);
  window.addEventListener("pageshow", open);
  window.addEventListener("online", open);
  open();
  return { close, sendPoint };
}
