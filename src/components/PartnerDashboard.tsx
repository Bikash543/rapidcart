"use client";

import type { StoreData } from "@/lib/catalog";
import PartnerHome from "./PartnerHome";
import { useStore } from "./useStore";
import s from "./Storefront.module.css";

export default function PartnerDashboard({ initial, name, signOutAction }: {
  initial: StoreData;
  name: string;
  signOutAction: () => Promise<void>;
}) {
  const { data, change, busy, error, offline, refresh, dismiss } = useStore(initial);

  return (
    <div className={s.store}>
      {(error || offline) && (
        <div className={s.notice} role="alert">
          <span>{error || "Updates paused. Reconnecting…"}</span>
          <button onClick={error ? dismiss : refresh}>{error ? "Dismiss" : "Retry"}</button>
        </div>
      )}
      <PartnerHome data={data} name={name} change={change} busy={busy}
        offline={offline} signOutAction={signOutAction} />
    </div>
  );
}
