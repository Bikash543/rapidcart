import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import GroceryPhoto from "@/components/GroceryPhoto";
import { MarketIcon as Icon } from "@/components/MarketIcon";
import { nextStatus, paymentLabel, price } from "@/lib/catalog";
import { getCatalog, getShopper, StoreError } from "@/lib/store";
import market from "@/components/Storefront.module.css";
import DeliveryIllustration from "./DeliveryIllustration";
import s from "./OrderSuccess.module.css";

export const metadata: Metadata = {
  title: "Order confirmation | RapidCart",
  robots: { index: false, follow: false },
};

async function fetchReceipt(id: string) {
  const db = await getShopper();
  if (db.courier || !/^[a-f0-9]{64}$/.test(id)) return null;
  // Receipt access is always personal, even if the shopper is a store admin.
  const order = await db.orders.findOne({ _id: id, owner: db.id, status: { $nin: ["Awaiting payment", "Expired"] } }, {
    projection: { items: 1, address: 1, total: 1, minutes: 1, status: 1, placed: 1, payment: 1, refund: 1 },
  });
  if (!order) return null;
  // Look up current photos only. The order holds the original pack sizes and prices.
  const catalog = await getCatalog(db).catch(() => null);
  return { order, products: catalog?.products ?? [], admin: db.admin, name: db.name };
}

export default async function OrderSuccess({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const receipt = await fetchReceipt(id).catch(error => {
    if (error instanceof StoreError && error.status === 401) redirect("/login");
    if (error instanceof StoreError && error.status === 403) redirect("/");
    return undefined;
  });
  if (receipt === null) notFound();
  if (!receipt) {
    return (
      <main className={`${market.store} ${s.fallback}`}>
        <h1>We couldn’t load your receipt.</h1>
        <p>Check your orders before placing another order.</p>
        <Link className={market.primary} href={`/?track=${id}`}>Check order</Link>
      </main>
    );
  }

  const { order, products, admin, name } = receipt;
  if (order.status === "Awaiting payment" || order.status === "Expired") notFound();
  const active = !!nextStatus(order.status);
  const cancelled = order.status === "Cancelled";
  const count = order.items.reduce((total, line) => total + line.quantity, 0);
  const shop = admin ? "/?view=shop" : "/";
  const first = name.trim().split(/\s+/)[0];
  const headline = cancelled ? "Order cancelled" : !active ? "Order delivered!" : "Order placed!";
  const cancellationMessage = order.payment !== "stripe" ? "You won’t be charged for this order."
    : order.refund === "succeeded" ? "Your refund was issued to your original payment method."
    : order.refund === "pending" ? "Your refund is being processed."
    : order.refund === "failed" ? "Your refund failed. Please contact the store with your order number."
    : "You paid online. Please contact the store for a refund update.";
  const message = cancelled ? cancellationMessage
    : !active ? "Thanks for shopping with RapidCart."
    : order.status === "Out for delivery" ? "Your groceries are on the way."
    : order.status === "Packing" ? "We’re packing your groceries."
    : `Thanks${first && first.length <= 22 ? ", " + first : ""}. We’ve received your order.`;

  return (
    <div className={`${market.store} ${s.page}`}>
      <header>
        <nav className={s.nav} aria-label="Store">
          <Link href="/" className={market.brand} aria-label="RapidCart home">
            <span><Icon name="bag" size={24} /></span>rapidcart<b>.</b>
          </Link>
          <Link href={shop} className={s.back}>Continue shopping <Icon name="arrow" size={17} /></Link>
        </nav>
      </header>
      <main className={s.main}>
        <section className={s.hero} data-cancelled={cancelled} aria-labelledby="order-heading">
          <div className={s.greeting}>
            <span className={s.check}>
              {cancelled ? <Icon name="close" size={25} /> : (
                <svg width="27" height="27" aria-hidden="true" viewBox="0 0 24 24" fill="none">
                  <path d="m4.5 12 5.1 5.1 10-10.2" stroke="currentColor" strokeWidth="2.7"
                    strokeLinecap="round" strokeLinejoin="round" pathLength="1" />
                </svg>
              )}
            </span>
            <h1 id="order-heading">{headline}</h1>
            <p>{message}</p>
          </div>
          {!cancelled && <DeliveryIllustration />}
        </section>

        <div className={s.columns}>
          <section className={s.card} aria-labelledby="delivery-heading">
            <h2 id="delivery-heading">Delivery details</h2>
            <dl className={s.details}>
              <div>
                <dt><Icon name="clock" size={21} />{active ? "Estimated delivery" : "Order status"}</dt>
                <dd>{active ? `${order.minutes} min from checkout` : order.status}</dd>
              </div>
              <div>
                <dt><Icon name="pin" size={21} />Delivery address</dt>
                <dd>{order.address}</dd>
              </div>
              <div>
                <dt><svg width="22" height="22" aria-hidden="true" viewBox="0 0 24 24" fill="none"
                  stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round">
                  <rect x="2.5" y="5" width="19" height="14" rx="2.5" /><circle cx="12" cy="12" r="3" />
                  <path d="M6 12h.1M18 12h.1" /></svg>Payment</dt>
                <dd>{paymentLabel(order)}</dd>
              </div>
            </dl>
            {active ? (
              <Link href={`/?track=${id}${admin ? "&view=shop" : ""}`} prefetch={false}
                className={`${market.primary} ${s.action}`}>Track order <Icon name="arrow" size={18} /></Link>
            ) : <Link href={shop} className={`${market.primary} ${s.action}`}>Back to shop <Icon name="arrow" size={18} /></Link>}
          </section>

          <section className={s.card} aria-labelledby="summary-heading">
            <div className={s.title}>
              <h2 id="summary-heading">Order summary</h2>
              <span>#{id.slice(0, 7).toUpperCase()}</span>
            </div>
            <ul className={s.items}>
              {order.items.map(line => {
                const product = products.find(p => p.id === line.id && p.name === line.name);
                return (
                  <li key={line.id}>
                    <span className={s.photo}>
                      {product ? <GroceryPhoto item={product} size={54} /> : <Icon name="bag" />}
                    </span>
                    <div>
                      <h3>{line.name}</h3>
                      <p>{line.size} · Qty {line.quantity}</p>
                    </div>
                    <strong>{price(line.price * line.quantity)}</strong>
                  </li>
                );
              })}
            </ul>
            <div className={s.total}>
              <span>{cancelled ? "Original total" : "Total"} <small>({count} {count === 1 ? "item" : "items"})</small></span>
              <strong>{price(order.total)}</strong>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
