import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { GroceryOrder, TrackingPoint } from "@/lib/catalog";
import { connectTracking } from "./trackingSocket";

type Point = Omit<TrackingPoint, "updatedAt">;
const endedMessage = "Sharing stopped. Check your assignment before trying again.";

function postPoint(id: string, point: Point | null) {
  return fetch("/api/store", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "track", id, point }),
    keepalive: point === null,
    signal: AbortSignal.timeout(10000),
  });
}

export function useDeliveryTracking(orders: GroceryOrder[]) {
  const [selected, setSelected] = useState<string | null>(null);
  const [feedback, setFeedback] = useState({ id: "", text: "" });
  const endWatch = useRef<(() => Promise<void>) | null>(null);
  const clearing = useRef<Promise<void> | null>(null);

  function onTrip(id: string | null) {
    return orders.some(order => order.id === id && order.accepted && order.status === "Out for delivery");
  }
  const sharing = onTrip(selected) ? selected : null;
  const stillOnTrip = useEffectEvent(onTrip);

  function start(id: string) {
    if (sharing) return;
    setFeedback({ id, text: "Finding your location…" });
    setSelected(id);
  }

  async function stop() {
    setFeedback({ id: "", text: "" });
    setSelected(null);
    await (endWatch.current?.() ?? clearing.current);
  }

  useEffect(() => {
    if (!sharing) return;
    const id = sharing;
    const previousClear = clearing.current;
    let waitingForClear = !!previousClear;
    let socket: ReturnType<typeof connectTracking> | undefined;
    let watch: number | undefined;
    let closed = false;
    let lastSent = 0;
    let lastFix = 0;
    let requesting = false;
    let pending: Promise<void> | undefined;
    let clear: Promise<void> | undefined;
    let latest: GeolocationPosition | undefined;
    let refresh: number | undefined;

    function end(clearRemote = true, leaving = false) {
      if (closed) return clear ?? Promise.resolve();
      closed = true;
      if (watch !== undefined) navigator.geolocation.clearWatch(watch);
      window.clearInterval(refresh);
      window.removeEventListener("pagehide", leave);
      // Clear after the last upload, so a slow update cannot bring back a stopped pin.
      clear = (async () => {
        // Start a keepalive request before a closing tab can suspend this code.
        const earlyClear = leaving && pending && lastSent ? postPoint(id, null).catch(() => {}) : undefined;
        if (pending) await pending;
        if (earlyClear) await earlyClear;
        socket?.close();
        if (!lastSent || !clearRemote) {
          await previousClear;
          return;
        }
        await postPoint(id, null).catch(() => { /* An offline pin also expires on the server. */ });
      })();
      clearing.current = clear;
      return clear;
    }

    function leave() {
      setFeedback({ id: "", text: "" });
      setSelected(null);
      void end(true, true);
    }

    function fail(message: string) {
      if (closed) return;
      setFeedback({ id, text: message });
      setSelected(null);
      void end();
    }

    async function send(position: GeolocationPosition) {
      const { latitude: lat, longitude: lng, accuracy } = position.coords;
      const point = { lat, lng, accuracy };
      let acknowledged = false;
      try {
        acknowledged = await socket?.sendPoint(point) ?? false;
      } catch { /* The HTTP endpoint also works without a socket. */ }
      if (closed) return;
      if (!acknowledged) {
        if (Date.now() - position.timestamp > 30_000) return;
        const response = await postPoint(id, point);
        if (closed) return;
        if ([400, 401, 403, 404, 409].includes(response.status)) return fail(endedMessage);
        if (!response.ok) throw new Error("Location upload failed.");
      }
      setFeedback({ id, text: "Live location on · Keep this page open" });
    }

    function upload() {
      if (closed || waitingForClear || !latest || pending || Date.now() - lastSent < 2_000) return;
      if (Date.now() - latest.timestamp > 30_000) {
        latest = undefined;
        return;
      }
      const position = latest;
      latest = undefined;
      lastSent = Date.now();
      pending = send(position).catch(() => {
        if (!closed) setFeedback({ id, text: "Connection lost. Retrying…" });
      }).finally(() => { pending = undefined; });
    }

    function found(position: GeolocationPosition) {
      if (closed || position.timestamp <= lastFix) return;
      if (Date.now() - position.timestamp > 30_000) {
        setFeedback({ id, text: "Waiting for a fresh GPS reading…" });
        return;
      }
      lastFix = position.timestamp;
      latest = position;
      upload();
    }

    function unavailable(error: GeolocationPositionError) {
      if (closed) return;
      if (error.code === 1) {
        fail("Location blocked. Allow access in browser settings, then retry.");
      } else if (Date.now() - lastFix > 20_000) {
        setFeedback({ id, text: "GPS signal lost. Retrying…" });
      }
    }

    // A rapid restart must not let the previous stop erase a new location.
    if (previousClear) void previousClear.then(() => {
      waitingForClear = false;
      upload();
    });
    endWatch.current = end;
    window.addEventListener("pagehide", leave);
    if (!window.isSecureContext || !navigator.geolocation) {
      queueMicrotask(() => fail("Location sharing needs HTTPS or localhost and a GPS-enabled browser."));
    } else {
      const options = { enableHighAccuracy: true, maximumAge: 0, timeout: 18000 };
      try {
        socket = connectTracking(id, "share", {
          onConnection: state => {
            if (state === "ended") fail(endedMessage);
          },
        });
      } catch { /* Continue over HTTP if the browser cannot open a socket. */ }
      try {
        watch = navigator.geolocation.watchPosition(found, unavailable, options);
        // Some browsers report only movement. Poll for a fresh fix when the watch goes quiet.
        function requestFix() {
          if (closed || requesting) return;
          requesting = true;
          navigator.geolocation.getCurrentPosition(position => {
            requesting = false;
            found(position);
          }, error => {
            requesting = false;
            unavailable(error);
          }, options);
        }
        let lastAttempt = Date.now();
        refresh = window.setInterval(() => {
          upload();
          if (Date.now() - Math.max(lastFix, lastAttempt) >= 10_000) {
            lastAttempt = Date.now();
            requestFix();
          }
        }, 1000);
      } catch {
        queueMicrotask(() => fail("Couldn’t start sharing. Check your location settings."));
      }
    }
    return () => {
      endWatch.current = null;
      // Completion and cancellation already remove the pin in the order update.
      void end(stillOnTrip(id));
    };
  }, [sharing]);

  return { sharing, feedback, start, stop };
}
