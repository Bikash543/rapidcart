import { useEffect, useState } from "react";
import type { GroceryOrder, TrackingPoint } from "@/lib/catalog";
import { connectTracking, type TrackingConnection } from "./trackingSocket";

type Reading = { id: string; point: TrackingPoint | null; revision: number };

export function useLiveTracking(order: GroceryOrder) {
  const [connection, setConnection] = useState<TrackingConnection>("connecting");
  const [reading, setReading] = useState<Reading>();
  const id = order.id;

  useEffect(() => {
    const socket = connectTracking(id, "watch", {
      onConnection(state) {
        setConnection(state);
        if (state === "ended") {
          setReading(undefined);
          window.dispatchEvent(new Event("rapidcart:delivery-ended"));
        }
      },
      onLocation(point, revision) {
        setReading(previous => previous?.id === id && previous.revision > revision
          ? previous : { id, point, revision });
      },
    });
    return socket.close;
  }, [id]);

  // A slow store refresh must never move the pin back or undo a stop-sharing event.
  const latest = reading?.id === id && reading.revision >= (order.trackingRevision ?? 0)
    ? reading.point : order.tracking;
  return { point: connection === "ended" ? undefined : latest ?? undefined, connection };
}
