"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import type { GroceryOrder, TrackingPoint } from "@/lib/catalog";
import { MarketIcon as Icon } from "./MarketIcon";
import { useLiveTracking } from "./useLiveTracking";
import s from "./TrackingMap.module.css";

const DeliveryMap = dynamic(() => import("./DeliveryMap"), {
  ssr: false,
  loading: () => <div className={s.loading}>Loading map…</div>,
});

// Checkout stores either a typed address or the GPS pin the shopper confirmed.
function deliveryPin(address: string) {
  const match = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(address);
  if (!match) return;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat, lng };
}

function distance(point: TrackingPoint, destination: { lat: number; lng: number }) {
  const rad = Math.PI / 180;
  const a = Math.sin((destination.lat - point.lat) * rad / 2) ** 2 +
    Math.cos(point.lat * rad) * Math.cos(destination.lat * rad) *
    Math.sin((destination.lng - point.lng) * rad / 2) ** 2;
  const metres = 12_742_000 * Math.asin(Math.sqrt(Math.min(1, a)));
  return metres < 1000 ? Math.round(metres) + " m" : (metres / 1000).toFixed(1) + " km";
}

export function TrackingMap({ order }: { order: GroceryOrder }) {
  const { point, connection } = useLiveTracking(order);
  const [now, setNow] = useState<number | null>(null);
  const hasPoint = !!point && connection !== "ended";

  useEffect(() => {
    if (!hasPoint) return;
    const tick = () => setNow(Date.now());
    tick();
    const timer = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [hasPoint]);

  const age = point && now ? Math.max(0, now - point.updatedAt) : 0;
  const seconds = Math.floor(age / 1000);
  if (connection === "ended" || !point || !now || age >= 90_000) {
    const message = connection === "ended" ? "Delivery tracking ended"
      : age >= 90_000 ? "Waiting for a fresh location"
      : connection === "connecting" ? "Connecting to delivery partner…"
      : connection === "fallback" ? "Waiting for a location update"
      : "Waiting for a live location";
    return (
      <section className={s.waiting} aria-label="Delivery tracking" data-connection={connection}>
        <Icon name="locate" size={18} /><strong role="status">{message}</strong>
      </section>
    );
  }

  const destination = deliveryPin(order.address);
  const coordinates = point.lat.toFixed(5) + ", " + point.lng.toFixed(5);
  const stale = age > 35_000;
  const live = connection === "live" && !stale;
  const label = stale ? "Location delayed" : live ? "Live location"
    : connection === "connecting" ? "Connecting…" : "Last known location";
  return (
    <section className={s.tracking} aria-label="Delivery tracking" data-connection={connection}>
      <header>
        <strong className={s.signal} data-live={live} role="status">{label}</strong>
        <small>{seconds < 5 ? "Just updated" : `Updated ${seconds}s ago`}</small>
      </header>
      <DeliveryMap lat={point.lat} lng={point.lng} destination={destination} />
      <div className={s.legend}>
        <b className={s.partner}>Partner</b>
        {destination && <b className={s.dropoff}>Drop-off</b>}
        <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(coordinates)}`}
          target="_blank" rel="noopener noreferrer">Google Maps <Icon name="arrow" size={14} /></a>
      </div>
      <p className={s.precision}>{destination ? <>{distance(point, destination)} straight line · </> : <>{coordinates} · </>}
        GPS ±{Math.round(point.accuracy)} m</p>
    </section>
  );
}
