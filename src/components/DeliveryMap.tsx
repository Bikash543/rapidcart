"use client";

import { useEffect, useRef, useState } from "react";
import * as L from "leaflet";
import "leaflet/dist/leaflet.css";
import { MarketIcon as Icon } from "./MarketIcon";
import s from "./TrackingMap.module.css";

type Position = { lat: number; lng: number };
type View = {
  map: L.Map;
  partner: L.Marker;
  line?: L.Polyline;
  streets: L.TileLayer;
  following: boolean;
};

function pin(kind: "partner" | "home") {
  const rider = kind === "partner";
  const glyph = rider
    ? '<circle cx="5" cy="17" r="3.5"/><circle cx="19" cy="17" r="3.5"/><path d="M5 17l4-8 4 8H5m8 0 4-8H9L8 6H5m11 0h2l1 11"/>'
    : '<path d="M3 11 12 3l9 8m-16-1v10h5v-6h4v6h5V10"/>';
  return L.divIcon({
    className: rider ? s.riderPin : s.homePin,
    html: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + glyph + '</svg>',
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });
}

function frameTrip(view: View) {
  const { map, partner, line } = view;
  if (line) {
    map.fitBounds(line.getBounds(), { padding: [42, 42], maxZoom: 17, animate: false });
  } else {
    map.setView(partner.getLatLng(), 16, { animate: false });
  }
  view.following = true;
}

export default function DeliveryMap({ lat, lng, destination }: Position & { destination?: Position }) {
  const container = useRef<HTMLDivElement>(null);
  const view = useRef<View | null>(null);
  const [streets, setStreets] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const dropLat = destination?.lat;
  const dropLng = destination?.lng;

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const map = L.map(element, {
      scrollWheelZoom: false, attributionControl: false, minZoom: 1, maxZoom: 19,
    });
    L.control.scale({ imperial: false, maxWidth: 65 }).addTo(map);
    L.control.attribution({ prefix: false }).addTo(map);
    const tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    });
    tiles.on("tileload", () => setUnavailable(false));
    tiles.on("tileerror", () => setUnavailable(true));

    const partner = L.marker([0, 0], {
      icon: pin("partner"), title: "Delivery partner", zIndexOffset: 1000,
    });
    let line: L.Polyline | undefined;
    if (dropLat !== undefined && dropLng !== undefined) {
      line = L.polyline([], { weight: 3, dashArray: "3 7", color: "#285e4c", interactive: false }).addTo(map);
      L.marker([dropLat, dropLng], { icon: pin("home"), title: "Drop-off" }).addTo(map);
    }
    const current: View = { map, partner, line, streets: tiles, following: true };
    view.current = current;
    // Respect manual browsing until the shopper taps Recenter.
    map.on("dragstart zoomstart", () => { current.following = false; });
    const observer = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
      if (current.following && map.hasLayer(partner)) frameTrip(current);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      tiles.off("tileload").off("tileerror");
      view.current = null;
      map.remove();
    };
  }, [dropLat, dropLng]);

  useEffect(() => {
    const current = view.current;
    if (!current) return;
    const { map, partner, line } = current;
    const point: L.LatLngTuple = [lat, lng];
    if (dropLat !== undefined && dropLng !== undefined) line?.setLatLngs([point, [dropLat, dropLng]]);
    partner.setLatLng(point);
    if (current.following) frameTrip(current);
    if (!map.hasLayer(partner)) partner.addTo(map);
  }, [lat, lng, dropLat, dropLng]);

  useEffect(() => {
    const current = view.current;
    if (!current) return;
    if (streets) current.streets.addTo(current.map);
    else current.streets.remove();
  }, [streets, dropLat, dropLng]);

  const sizeLabel = expanded ? "Collapse map" : "Expand map";
  return (
    <>
      <div className={s.frame} data-expanded={expanded}>
        <div className={s.map} ref={container} role="region" aria-label="Delivery map" />
        <div className={s.tools}>
          <button type="button" aria-label={sizeLabel} title={sizeLabel} aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" aria-hidden="true">
              <path d={expanded
                ? "M9 3v6H3m18 0h-6V3M3 15h6v6m6 0v-6h6"
                : "M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6"} />
            </svg>
          </button>
          <button type="button" aria-label="Recenter map" title="Recenter map"
            onClick={() => { if (view.current) frameTrip(view.current); }}>
            <Icon name="locate" size={19} />
          </button>
        </div>
      </div>
      <div className={s.tiles}>
        <small role="status">{!streets ? "Streets hidden" : unavailable ? "Street map unavailable" : "Street map"}</small>
        <button type="button" onClick={() => { setUnavailable(false); setStreets(!streets); }}>
          {streets ? "Hide streets" : "Show streets"}
        </button>
      </div>
    </>
  );
}
