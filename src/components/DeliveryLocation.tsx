"use client";

import { useEffect, useState } from "react";
import { MarketIcon as Icon } from "./MarketIcon";
import s from "./Storefront.module.css";

type Town = [number, number, string];
let towns: Promise<Town[]> | undefined;

async function nearestTown(latitude: number, longitude: number) {
  // Match locally so looking up a place name never sends the delivery pin to a third party.
  towns ??= fetch("/market/towns.json").then(async response => {
    if (!response.ok) throw new Error("Place names unavailable");
    return (await response.json()).places as Town[];
  }).catch(error => { towns = undefined; throw error; });
  const scale = Math.cos(latitude * Math.PI / 180);
  let distance = (20 / 111) ** 2; // Only label pins within about 20 km of a known town.
  let label = "";
  for (const [lat, lon, name] of await towns) {
    const dy = lat / 1000 - latitude;
    if (dy > .19) break;
    if (dy < -.19) continue;
    const dx = Math.abs(lon / 1000 - longitude);
    const squared = dy * dy + (Math.min(dx, 360 - dx) * scale) ** 2;
    if (squared < distance) {
      distance = squared;
      label = name;
    }
  }
  return label;
}

type Fix = { point: string; town: string; accuracy: number };
const empty: Fix = { point: "", town: "", accuracy: 0 };

export function useLiveLocation(key: string, ready: boolean, manual: string) {
  const [fix, setFix] = useState(empty);
  const [problem, setProblem] = useState("");
  const [pending, setPending] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const preference = key + ":live";

  function request() {
    try { localStorage.setItem(preference, "on"); } catch { /* Use this visit only. */ }
    setAttempt(value => Math.max(0, value) + 1);
  }

  function stop() {
    try { localStorage.setItem(preference, "off"); } catch { /* Use this visit only. */ }
    setAttempt(-1);
    setPending(false);
    setProblem("");
    setFix(empty);
  }

  useEffect(() => {
    if (!ready || attempt < 0) return;
    let mode = "";
    try { mode = localStorage.getItem(preference) || ""; } catch { /* Storage can be blocked. */ }
    if (attempt === 0 && (mode === "off" || (manual && mode !== "on"))) return;

    let active = true;
    let watch: number | undefined;
    let permission: PermissionStatus | undefined;
    let update = 0;
    function clear() {
      update++;
      if (watch !== undefined) navigator.geolocation.clearWatch(watch);
      watch = undefined;
    }

    function blocked() {
      clear();
      setPending(false);
      setFix(empty);
      setProblem("Location blocked. Allow location in your browser settings or enter an address.");
    }

    function start() {
      if (!active || watch !== undefined) return;
      if (!window.isSecureContext || !navigator.geolocation) {
        setProblem("Live location needs HTTPS or localhost. Enter your address instead.");
        return;
      }
      if (permission?.state === "denied") { blocked(); return; }
      setPending(true);
      setProblem("");
      try {
        watch = navigator.geolocation.watchPosition(({ coords }) => {
          if (!active) return;
          const latest = ++update;
          const { latitude, longitude, accuracy } = coords;
          const point = latitude.toFixed(5) + ", " + longitude.toFixed(5);
          setFix(prev => ({ point, town: prev.town, accuracy: Math.round(accuracy) }));
          setProblem("");
          setPending(false);
          nearestTown(latitude, longitude).then(town => {
            if (active && latest === update) setFix(prev => ({ ...prev, town }));
          }).catch(() => {
            if (active && latest === update) setFix(prev => ({ ...prev, town: "" }));
          });
        }, error => {
          if (!active) return;
          if (error.code === 1) { blocked(); return; }
          // Keep the watch alive for a recovered signal, but never offer a stale pin at checkout.
          update++;
          setPending(false);
          setFix(empty);
          setProblem("Couldn’t determine your location. Check device location services or enter an address.");
        }, { enableHighAccuracy: true, maximumAge: 10000, timeout: 15000 });
      } catch {
        setPending(false);
        setProblem("Location unavailable. Retry or enter a delivery address.");
      }
    }

    // Defer startup until after the saved address and tracking preference have been restored.
    const timer = window.setTimeout(async () => {
      if (navigator.permissions) {
        try {
          const result = await navigator.permissions.query({ name: "geolocation" });
          if (!active) return;
          permission = result;
          permission.onchange = () => {
            if (!active) return;
            if (result.state === "granted") start();
            else blocked();
          };
        } catch { /* Some browsers expose geolocation without the Permissions API. */ }
      }
      start();
    }, 0);

    return () => {
      active = false;
      window.clearTimeout(timer);
      clear();
      if (permission) permission.onchange = null;
    };
  }, [ready, attempt, preference, manual]);

  return { ...fix, pending, problem, request, stop };
}

export function DeliveryLocation({ live, manual, save }: {
  live: ReturnType<typeof useLiveLocation>;
  manual: string;
  save: (address: string) => void;
}) {
  const [input, setInput] = useState(manual);
  return (
    <>
      <div className={s.live}>
        <Icon name="locate" size={26} />
        <h3>{live.point ? (live.town ? `Near ${live.town}` : "Live location on") : "Use your current location"}</h3>
        <p>Allow location access to follow your device while the store is open. Only the pin you confirm at checkout is shared with the store.</p>
        {live.point && <>
          <strong aria-live="polite">{live.point}</strong>
          <p>{live.accuracy > 0 && `Device accuracy ±${live.accuracy} m. `}Confirm your pin before placing an order.</p>
          {live.town && <small>Approximate town from <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">GeoNames</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a></small>}
        </>}
        {live.problem && <p role="alert">{live.problem}</p>}
        {live.point || live.pending ? (
          <button className={s.link} onClick={live.stop}>{live.pending ? "Finding location… Cancel" : "Stop live location"}</button>
        ) : <button className={s.primary} onClick={live.request}>Use live location</button>}
        {live.point && <button className={s.primary} onClick={() => save(manual)}>Done</button>}
      </div>
      <form className={s.address} onSubmit={event => {
        event.preventDefault();
        if (input.trim().length < 4) return;
        live.stop();
        save(input.trim());
      }}>
        <label htmlFor="area">Or enter a delivery address</label>
        <input id="area" placeholder="Street, building and neighborhood" autoComplete="street-address"
          minLength={4} required maxLength={180} value={input} onChange={event => setInput(event.target.value)} />
        <p>Manual addresses are saved on this device.</p>
        <button className={s.primary} disabled={input.trim().length < 4}>Save address</button>
        {manual && <button type="button" className={s.link} onClick={() => { live.stop(); save(""); }}>Remove address</button>}
      </form>
    </>
  );
}
