"use client";

import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from "react";
import { nextStatus, paymentLabel, price, stockLimit, type GroceryOrder, type Partner, type StoreData } from "@/lib/catalog";
import type { Change } from "./useStore";
import { MarketIcon as Icon } from "./MarketIcon";
import { TrackingMap } from "./TrackingMap";
import DeliveryChat from "./DeliveryChat";
import AddressBook from "./AddressBook";
import { BuyAgain, type Repeat } from "./OrderHistory";
import shop from "./Shopping.module.css";
import s from "./Storefront.module.css";
import a from "./AdminHome.module.css";

type Actions = { change: Change; busy: boolean };

type OrderActions = Actions & { admin: boolean; partners?: Partner[]; repeat?: Repeat };

function Assignment({ order, partners = [], busy, change }: Actions & { order: GroceryOrder; partners?: Partner[] }) {
  const [selected, setSelected] = useState("");
  const candidates = partners.filter(p => p.approved && p.id !== order.partnerId);
  const target = candidates.find(p => p.id === selected);

  function assign(partnerId: string | null) {
    if (order.partnerId) {
      const question = partnerId ? `Reassign this delivery from ${order.partnerName} to ${target?.name}?`
        : `Remove ${order.partnerName} from this delivery?`;
      if (!window.confirm(question)) return;
    }
    void change({ action: "assign", id: order.id, partnerId });
  }

  return (
    <section className={a.assignment} aria-label="Order assignment">
      <div className={a.assignmentTitle}>
        <strong>Delivery partner</strong>
        {order.partnerId && <button disabled={busy} onClick={() => assign(null)}>Unassign</button>}
      </div>
      {order.partnerId && <p aria-live="polite">
        {order.partnerName} · {order.accepted ? "Accepted" : "Awaiting acceptance"}
      </p>}
      {candidates.length > 0 ? (
        <div className={a.assignControls}>
          <select aria-label="Delivery partner" disabled={busy} value={target?.id ?? ""}
            onChange={event => setSelected(event.target.value)}>
            <option value="">{order.partnerId ? "Choose another partner" : "Choose a partner"}</option>
            {candidates.map(person => (
              <option key={person.id} value={person.id}>{person.name} · {person.phone}</option>
            ))}
          </select>
          <button disabled={busy || !target} onClick={() => target && assign(target.id)}>
            {order.partnerId ? "Reassign" : "Assign"}
          </button>
        </div>
      ) : !order.partnerId && <p>Approve a delivery partner on the dashboard to assign this order.</p>}
    </section>
  );
}

export function OrderCard({ order, admin, partners, change, busy, repeat }: OrderActions & { order: GroceryOrder }) {
  const next = nextStatus(order.status);
  const canAdvance = admin && (order.status !== "Packing" || (order.partnerId && order.accepted));
  return (
    <article className={s.orderCard}>
      <div><strong>#{order.id.slice(0, 7).toUpperCase()}</strong><span>{order.status}</span></div>
      <p>{new Date(order.placed).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</p>
      {admin && <h3>{order.customer} · {order.phone}</h3>}
      <p>{order.address}</p>
      <ul>{order.items.map(item => <li key={item.id}>{item.quantity} × {item.name} ({item.size})</li>)}</ul>
      <div><strong>{price(order.total)}</strong>{next && <small>Est. {order.minutes} min</small>}</div>
      <p className={shop.paymentLabel}>{paymentLabel(order)}</p>
      {admin && order.status === "Packing" && (
        <Assignment key={order.partnerId ?? "unassigned"} order={order} partners={partners} change={change} busy={busy} />
      )}
      {order.partnerName && (order.status === "Out for delivery" || (order.accepted && !admin && order.status === "Packing")) && (
        <p className={a.assignedTo}><Icon name="user" size={15} />
          {order.status === "Packing" ? `${order.partnerName} accepted your delivery` : `Delivery partner · ${order.partnerName}`}
        </p>
      )}
      {order.status === "Out for delivery" && order.partnerName && <TrackingMap key={order.id} order={order} />}
      {!admin && <DeliveryChat order={order} />}
      {!next && !admin && repeat && <footer><BuyAgain order={order} repeat={repeat} /></footer>}
      {next && <footer>
        {canAdvance && <button disabled={busy} className={s.primary}
          onClick={() => change({ action: "status", id: order.id, status: next })}>Mark as {next.toLowerCase()}</button>}
        {(admin || order.status === "Placed") && <button className={s.danger} disabled={busy} onClick={() => {
          const question = order.payment === "stripe"
            ? "Cancel this order and issue a full refund to the original payment method?"
            : "Cancel this order?";
          if (window.confirm(question)) void change({ action: "status", id: order.id, status: "Cancelled" });
        }}>Cancel order</button>}
      </footer>}
    </article>
  );
}

export function OrderList({ orders, admin, partners, change, busy, repeat }: OrderActions & { orders: GroceryOrder[] }) {
  const active = orders.filter(order => nextStatus(order.status));
  const past = orders.filter(order => !nextStatus(order.status));
  function orderCard(order: GroceryOrder) {
    return <OrderCard key={order.id} order={order} repeat={repeat} admin={admin} partners={partners} busy={busy} change={change} />;
  }
  return (
    <>
      {!active.length && <div className={s.empty}>
        <Icon name="orders" size={40} /><h3>No ongoing orders</h3>
        <p>New orders will appear here.</p>
      </div>}
      <div className={s.orderList}>{active.map(orderCard)}</div>
      {!!past.length && <><h3 className={s.recent}>Recent orders</h3><div className={s.orderList}>{past.map(orderCard)}</div></>}
    </>
  );
}

function newRequestId() {
  return crypto.randomUUID?.() ??
    Array.from(crypto.getRandomValues(new Uint8Array(18)), byte => byte.toString(16).padStart(2, "0")).join("");
}

export function Checkout({ data, items, destination, change, busy, done, userId, onRedirecting }: Actions & {
  data: StoreData;
  items: { id: number; quantity: number }[];
  destination: string;
  done: (orderId: string) => void;
  userId: string;
  onRedirecting: (pending: boolean) => void;
}) {
  const [editedAddress, setAddress] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [card, setCard] = useState(false);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState("");
  const address = editedAddress ?? destination;
  const [quote] = useState({ version: data.version, items });
  const cashRequest = useRef("");
  const stripeRequest = useRef<{ address: string; id: string } | null>(null);
  const pending = useRef<AbortController | null>(null);
  const overLimit = quote.items.some(line => {
    const product = data.products.find(p => p.id === line.id);
    return !product || stockLimit(product) < line.quantity;
  });
  const cartChanged = items.length !== quote.items.length || items.some((item, index) =>
    item.id !== quote.items[index].id || item.quantity !== quote.items[index].quantity);
  const changed = quote.version !== data.version || !items.length || overLimit || cartChanged;
  const total = items.reduce((sum, line) => sum + (data.products.find(p => p.id === line.id)?.price ?? 0) * line.quantity, 0);
  const currency = data.stripeCurrency;
  const blocked = changed || busy || editing || opening || !!data.pendingCheckout || address.trim().length < 4 || (card && !currency);

  const releaseCheckout = useEffectEvent(() => onRedirecting(false));
  useEffect(() => {
    // Returning with the browser Back button can restore the page mid-redirect.
    function restore(event: PageTransitionEvent) {
      if (!event.persisted || !pending.current) return;
      pending.current.abort();
      pending.current = null;
      setOpening(false);
      releaseCheckout();
    }
    window.addEventListener("pageshow", restore);
    return () => {
      window.removeEventListener("pageshow", restore);
      if (pending.current) {
        pending.current.abort();
        pending.current = null;
        releaseCheckout();
      }
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (blocked || pending.current) return;
    const details = { address: address.trim(), items: quote.items, version: quote.version };
    // Pin the confirmed address for both payment methods so GPS updates cannot change a retry.
    setAddress(details.address);
    if (!card) {
      cashRequest.current ||= newRequestId();
      const placed = await change({ action: "order", ...details, requestId: cashRequest.current });
      if (placed && placed.orderId) done(placed.orderId);
      return;
    }

    if (stripeRequest.current?.address !== details.address) {
      stripeRequest.current = { address: details.address, id: newRequestId() };
    }
    const controller = new AbortController();
    pending.current = controller;
    setError("");
    setOpening(true);
    onRedirecting(true);
    let leaving = false;
    try {
      const response = await fetch("/api/stripe/checkout", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...details, requestId: stripeRequest.current.id }),
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30000)]),
      });
      const result = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok) {
        if (response.status === 422) stripeRequest.current = null;
        setError(typeof result?.message === "string" ? result.message : "Couldn’t start card payment. Try again.");
        return;
      }
      const { orderId, url } = result;
      if (typeof orderId !== "string" || !/^[a-f0-9]{64}$/.test(orderId)) {
        setError("Couldn’t verify the order. Please try again.");
        return;
      }
      if (url == null) {
        done(orderId);
        return;
      }
      const target = typeof url === "string" ? new URL(url) : null;
      if (target?.protocol !== "https:" || target.host !== "checkout.stripe.com" || target.username || target.password) {
        setError("Couldn’t verify the Stripe checkout link. Please try again.");
        return;
      }
      try {
        sessionStorage.setItem("rapidcart:checkout:" + userId, JSON.stringify({ orderId, items: quote.items }));
      } catch { /* Payment can continue. Leave the cart intact if storage is blocked. */ }
      window.location.assign(target.href);
      leaving = true;
    } catch {
      if (!controller.signal.aborted) setError("Couldn’t open Stripe. Check your connection and try again.");
    } finally {
      if (!leaving && !controller.signal.aborted) {
        pending.current = null;
        setOpening(false);
        onRedirecting(false);
      }
    }
  }

  return (
    <>
      <div className={s.address}>
        <label htmlFor="destination">Confirm delivery address or pin</label>
        <input id="destination" form="place-order" disabled={editing || busy || opening} value={address} onChange={event => setAddress(event.target.value)}
          placeholder="Street, building and neighborhood" minLength={4} required maxLength={180} />
        <p>The store and the partner who accepts your delivery can see this address. Your pin stays fixed after confirmation.</p>
      </div>
      {!data.admin && <div inert={busy || opening}>
        <AddressBook value={address} onSelect={setAddress} mode="checkout" allowDefault={editedAddress === null} onEditing={setEditing} />
      </div>}
      <form id="place-order" className={shop.review} onSubmit={submit}>
        {items.map(line => {
          const product = data.products.find(p => p.id === line.id)!;
          return <div className={s.row} key={line.id}><span>{line.quantity} × {product.name}</span>
            <strong>{price(product.price * line.quantity)}</strong></div>;
        })}
        <div className={s.total}><span>Total</span><strong>{price(total)}</strong></div>
        <strong>Estimated delivery · {data.minutes} min</strong>
        <fieldset className={shop.methods} disabled={busy || opening}>
          <legend>Payment method</legend>
          <label className={shop.method} data-selected={!card}>
            <input type="radio" name="payment" value="cash" checked={!card} aria-label="Cash on delivery"
              onChange={() => { setCard(false); setError(""); }} />
            <span><strong>Cash on delivery</strong><small>Pay when your groceries arrive.</small></span>
            <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
              <rect x="2" y="5" width="20" height="14" rx="3" /><circle cx="12" cy="12" r="3" />
              <path d="M5 12h1m12 0h1" strokeLinecap="round" />
            </svg>
          </label>
          <label className={shop.method} data-selected={card} data-unavailable={!currency}>
            <input type="radio" name="payment" value="stripe" disabled={!currency} checked={card}
              aria-label="Card via Stripe" aria-describedby="stripe-description"
              onChange={() => { setCard(true); setError(""); }} />
            <span><strong>Card via Stripe</strong><small id="stripe-description">
              {currency ? (data.stripeTest ? "Test mode · No real charge" : "Pay securely online.") : "Card payments unavailable."}
            </small></span>
            <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
              <rect x="2" y="4.5" width="20" height="15" rx="3" /><path d="M2 10h20m-16 5h4" strokeLinecap="round" />
            </svg>
          </label>
        </fieldset>
        {card && currency && <p className={shop.stripeNote}>
          You’ll go to Stripe to pay <strong>{currency} {total.toLocaleString("en-IN")}</strong> and return here after payment.
        </p>}
        {error && <p role="alert">{error}</p>}
        {!opening && data.pendingCheckout && (
          <a className={s.link} href={`/payment/${data.pendingCheckout}`}>Review open card payment <Icon name="arrow" size={16} /></a>
        )}
        {changed && <p role="alert">{overLimit ? "Some items are no longer available in this quantity." : cartChanged ? "Your items changed." : "The catalog changed."} Return to your cart to review your order.</p>}
        <button disabled={blocked} className={s.primary}>
          {card ? (opening ? "Opening Stripe…" : "Continue to Stripe") : busy ? "Placing order…" : "Place order"}
          {card && !opening && <Icon name="arrow" size={17} />}
        </button>
      </form>
    </>
  );
}
