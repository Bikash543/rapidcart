"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { nextStatus, type StoreChange, type StoreData } from "@/lib/catalog";

type ChangeResult = { orderId?: string } | false;
export type Change = (change: Exclude<StoreChange, { action: "track" }>) => Promise<ChangeResult>;

export function useStore(initial: StoreData, storageKey?: string) {
  const [data, setData] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [offline, setOffline] = useState(false);
  const updating = useRef(false);
  const generation = useRef(0);
  const refreshing = useRef(false);

  const refresh = useCallback(async () => {
    if (updating.current || refreshing.current || document.hidden) return;
    refreshing.current = true;
    const request = ++generation.current;
    try {
      const response = await fetch("/api/store", { cache: "no-store", signal: AbortSignal.timeout(12000) });
      if (response.status === 401 || response.status === 403) { window.location.reload(); return; }
      if (!response.ok) throw new Error();
      const fresh: StoreData = await response.json();
      if (request === generation.current) {
        setData(fresh);
        setOffline(false);
      }
    } catch {
      if (request === generation.current) setOffline(true);
    } finally {
      refreshing.current = false;
    }
  }, []);

  const interval = data.courier || data.orders.some(order => nextStatus(order.status)) ? 5000 : 10000;
  useEffect(() => {
    const timer = setInterval(refresh, interval);
    window.addEventListener("focus", refresh);
    window.addEventListener("rapidcart:chat-read", refresh);
    window.addEventListener("rapidcart:delivery-ended", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("rapidcart:chat-read", refresh);
      window.removeEventListener("rapidcart:delivery-ended", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [refresh, interval]);

  const change: Change = useCallback(async (body: StoreChange) => {
    if (updating.current) return false;
    updating.current = true;
    generation.current++;
    setBusy(true);
    setError("");
    if (body.action === "favorite") {
      setData(previous => ({ ...previous, saved: body.save
        ? [...new Set([...previous.saved, body.id])]
        : previous.saved.filter(id => id !== body.id) }));
    }
    let success: ChangeResult = false;
    try {
      const response = await fetch("/api/store", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body), signal: AbortSignal.timeout(30000),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.message || "Could not save. Please try again.");
      } else {
        const { orderId, ...snapshot } = result;
        if (body.action === "order" && (typeof orderId !== "string" || !/^[a-f0-9]{64}$/.test(orderId))) {
          throw new Error("Missing order confirmation.");
        }
        setData(snapshot);
        setOffline(false);
        success = { orderId };
      }
    } catch {
      setError("Could not confirm this change. Check your connection and try again.");
    } finally {
      updating.current = false;
      setBusy(false);
    }
    if (!success) {
      if (body.action === "favorite") {
        setData(previous => ({ ...previous, saved: body.save
          ? previous.saved.filter(id => id !== body.id) : [...new Set([...previous.saved, body.id])] }));
      }
      void refresh();
    }
    return success;
  }, [refresh]);

  // Import favorites from the earlier device-only storefront once per account.
  useEffect(() => {
    async function migrate() {
      if (!storageKey) return;
      try {
        const key = storageKey + ":favorites-imported";
        if (localStorage.getItem(key)) return;
        const { saved } = JSON.parse(localStorage.getItem(storageKey) || "{}");
        if (Array.isArray(saved) && saved.length && !await change({ action: "import", ids: saved })) return;
        localStorage.setItem(key, "yes");
      } catch { /* Blocked storage doesn't prevent account favorites. */ }
    }
    void migrate();
  }, [storageKey, change]);

  return { data, change, busy, error, offline, refresh, dismiss: () => setError("") };
}
