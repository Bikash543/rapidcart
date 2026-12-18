"use client";

import { useEffect, useState } from "react";
import { paymentLabel, price, type GroceryOrder } from "@/lib/catalog";
import { MarketIcon as Icon } from "./MarketIcon";
import s from "./Shopping.module.css";

export type PastOrder = Pick<GroceryOrder, "id" | "status" | "placed" | "total" | "items" | "address" | "payment" | "refund">;
export type Repeat = (order: PastOrder) => void;
type Page = { orders: PastOrder[]; before: string | null };

export function BuyAgain({ order, repeat }: { order: PastOrder; repeat: Repeat }) {
  return (
    <button type="button" className={s.again} onClick={() => repeat(order)}>
      <Icon name="history" size={16} /> Buy again
    </button>
  );
}

function Receipt({ order, repeat }: { order: PastOrder; repeat: Repeat }) {
  const count = order.items.reduce((sum, line) => sum + line.quantity, 0);
  return (
    <article className={s.receipt}>
      <header>
        <strong>#{order.id.slice(0, 7).toUpperCase()}</strong>
        <span data-cancelled={order.status === "Cancelled"}>{order.status}</span>
      </header>
      <time dateTime={new Date(order.placed).toISOString()}>
        {new Date(order.placed).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}
      </time>
      <p>{order.items.slice(0, 3).map(item => item.name).join(", ")}
        {order.items.length > 3 && " and " + (order.items.length - 3) + " more"}</p>
      <details>
        <summary>Order details · {count} {count === 1 ? "item" : "items"} <Icon name="down" size={15} /></summary>
        <ul>
          {order.items.map(item => (
            <li key={item.id}>
              <div>{item.name}<small>{item.size} · {item.quantity} × {price(item.price)}</small></div>
              <strong>{price(item.price * item.quantity)}</strong>
            </li>
          ))}
        </ul>
        <p className={s.destination}><Icon name="pin" size={15} />{order.address}</p>
      </details>
      <footer>
        <div><strong>{price(order.total)}</strong><small>{paymentLabel(order)}</small></div>
        <BuyAgain order={order} repeat={repeat} />
      </footer>
    </article>
  );
}

function Results({ query, status, repeat }: { query: string; status: string; repeat: Repeat }) {
  const [orders, setOrders] = useState<PastOrder[]>([]);
  const [before, setBefore] = useState<string | null>(null);
  const [cursor, setCursor] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ q: query, status });
    if (cursor) params.set("before", cursor);
    async function load() {
      try {
        const response = await fetch("/api/store/history?" + params, {
          cache: "no-store", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
        });
        if (!response.ok) throw new Error();
        const page: Page = await response.json();
        if (controller.signal.aborted) return;
        setOrders(previous => cursor ? [...previous, ...page.orders] : page.orders);
        setBefore(page.before);
      } catch {
        if (!controller.signal.aborted) setError("Couldn’t load your orders.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    const timer = window.setTimeout(load, query && !cursor ? 280 : 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, status, cursor, attempt]);

  return (
    <div className={s.results} aria-busy={loading}>
      {orders.map(order => <Receipt key={order.id} order={order} repeat={repeat} />)}
      {loading ? <p role="status">Loading orders…</p> : error ? (
        <button className={s.more} onClick={() => { setLoading(true); setError(""); setAttempt(n => n + 1); }}>
          {error} Try again
        </button>
      ) : !orders.length ? (
        <div className={s.nothing}>
          <Icon name="history" size={30} />
          <h3>{query || status ? "No matching orders" : "No past orders yet"}</h3>
          <p>{query || status ? "Change the search or filter to see more." : "Delivered and cancelled orders will appear here."}</p>
        </div>
      ) : before && (
        <button className={s.more} onClick={() => { setLoading(true); setCursor(before); }}>Load older orders</button>
      )}
    </div>
  );
}

export default function OrderHistory({ repeat }: { repeat: Repeat }) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");
  const query = search.trim();
  return (
    <section className={s.history} aria-label="Past purchases">
      <label className={s.search}>
        <Icon name="search" size={18} />
        <input type="search" aria-label="Search order history" placeholder="Search by item or order number"
          maxLength={80} value={search} onChange={event => setSearch(event.target.value)} />
      </label>
      <div className={s.filters} role="group" aria-label="Order status">
        {["All", "Delivered", "Cancelled"].map(value => (
          <button key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>{value}</button>
        ))}
      </div>
      <Results key={filter + ":" + query} query={query} status={filter === "All" ? "" : filter} repeat={repeat} />
    </section>
  );
}
