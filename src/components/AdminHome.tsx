"use client";

import { useState } from "react";
import Image from "next/image";
import { LOW_STOCK, activeStatuses, nextStatus, paymentLabel, price, type Product, type StoreData } from "@/lib/catalog";
import { MarketIcon as Icon } from "./MarketIcon";
import GroceryPhoto from "./GroceryPhoto";
import { OrderCard } from "./StoreOrders";
import { StockLabel } from "./StoreAdmin";
import type { Change } from "./useStore";
import a from "./AdminHome.module.css";

type AdminHomeProps = {
  data: StoreData;
  query: string;
  busy: boolean;
  offline: boolean;
  change: Change;
  add: () => void;
  edit: (product: Product) => void;
  manage: () => void;
  resetSearch: () => void;
};

const filters = ["All", ...activeStatuses] as const;

function PartnerRoster({ data, busy, change }: Pick<AdminHomeProps, "data" | "busy" | "change">) {
  const partners = data.partners ?? [];
  const pending = partners.filter(person => !person.approved);
  const approved = partners.filter(person => person.approved);
  const assignments = new Map<string, number>();
  for (const order of data.orders) {
    if (order.partnerId && nextStatus(order.status)) {
      assignments.set(order.partnerId, (assignments.get(order.partnerId) ?? 0) + 1);
    }
  }

  return (
    <section className={a.panel} aria-label="Delivery partners">
      <div className={a.heading}>
        <h2>Delivery partners <span>{partners.length}</span></h2>
      </div>
      {partners.length === 0 ? (
        <p className={a.summary}>New delivery partners will appear here for approval.</p>
      ) : (
        <>
          <p className={a.teamCounts} aria-live="polite">
            {approved.length} approved · {pending.length} pending
          </p>
          <ul className={a.roster}>
            {[...pending, ...approved].map(person => {
              const count = assignments.get(person.id) ?? 0;
              return (
                <li key={person.id}>
                  <div className={a.avatar} aria-hidden="true">{person.name.slice(0, 1).toUpperCase()}</div>
                  <div className={a.identity}>
                    <strong>{person.name}</strong>
                    <a href={`tel:${person.phone}`}>{person.phone}</a>
                  </div>
                  {person.approved ? (
                    <span className={a.workload}>{count ? `${count} active` : "Approved"}</span>
                  ) : (
                    <button className={a.approve} disabled={busy}
                      aria-label={`Approve ${person.name}`}
                      onClick={() => {
                        if (window.confirm(`Approve ${person.name} (${person.phone}) as a delivery partner? They’ll see customer contact details and addresses for deliveries they accept.`)) {
                          void change({ action: "approvePartner", partnerId: person.id });
                        }
                      }}>Approve</button>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

export default function AdminHome({ data, query, busy, offline, change, add, edit, manage, resetSearch }: AdminHomeProps) {
  const [filter, setFilter] = useState<typeof filters[number]>("All");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [history, setHistory] = useState(false);
  const [stockFilter, setStockFilter] = useState<"All" | "Low stock" | "Sold out">("All");
  const active = data.orders.filter(order => nextStatus(order.status));
  const recent = data.orders.filter(order => !nextStatus(order.status));
  const orders = (history ? recent : active).filter(order =>
    (history || filter === "All" || order.status === filter) &&
    [order.customer, order.phone, "#" + order.id.slice(0, 7), order.address, order.partnerName ?? "", ...order.items.map(item => item.name)]
      .some(field => field.toLowerCase().includes(query)));
  const groceries = data.products.filter(p => p.name.toLowerCase().includes(query));
  const lowStock = groceries.filter(p => p.stock !== undefined && p.stock > 0 && p.stock <= LOW_STOCK);
  const soldOut = groceries.filter(p => p.stock === 0);
  const visible = stockFilter === "Low stock" ? lowStock
    : stockFilter === "Sold out" ? soldOut
    : query ? groceries : groceries.slice(0, 5);

  return (
    <div className={a.dashboard}>
      <section className={a.hero} aria-label="Store controls">
        <Image src="/market/greens.webp" alt="" unoptimized fill loading="eager" />
        <div className={a.intro}>
          <span className={a.eyebrow}><Icon name="store" size={16} /> Admin</span>
          <h1>Store overview</h1>
          <div className={a.tools}>
            <button className={a.add} onClick={add}><Icon name="plus" size={19} />Add grocery</button>
            <button onClick={manage}><Icon name="edit" size={16} />Manage store</button>
          </div>
        </div>
      </section>

      <div className={a.columns}>
        <section className={a.panel} aria-label="Store orders">
          <div className={a.heading}>
            <h2>{history ? "Recent orders" : "Current orders"} <span aria-live="polite">{history ? recent.length : active.length}</span></h2>
            <button className={a.text} onClick={() => { setHistory(!history); setExpanded(null); setFilter("All"); }}>
              <Icon name={history ? "left" : "history"} size={17} />{history ? "Current" : "Recent"}
            </button>
          </div>
          {history ? <p className={a.summary}>Last 8 delivered or cancelled orders</p> :
            <div className={a.filters} role="group" aria-label="Filter by order status">
              {filters.map(status => (
                <button key={status} aria-pressed={filter === status} onClick={() => {
                  setFilter(status);
                  setExpanded(null);
                }}>{status}</button>
              ))}
            </div>}
          {!!orders.length && <div className={a.headings} aria-hidden="true">
            <span>Order</span><span>Customer</span><span>Total</span><span>Status</span>
          </div>}
          {orders.map(order => {
            const open = expanded === order.id;
            const count = order.items.reduce((sum, item) => sum + item.quantity, 0);
            return (
              <div key={order.id} className={a.entry}>
                <button className={a.order} aria-expanded={open}
                  onClick={() => setExpanded(open ? null : order.id)}>
                  <span className={a.id}>#{order.id.slice(0, 7).toUpperCase()}
                    <small>{count} {count === 1 ? "item" : "items"}</small>
                  </span>
                  <span className={a.customer}>
                    {order.customer}
                    {order.status === "Packing" && (
                      <small>{!order.partnerId ? "Needs a partner" : order.accepted ? "Pickup accepted" : "Awaiting acceptance"}</small>
                    )}
                    {order.status === "Out for delivery" && order.partnerName && <small>{order.partnerName}</small>}
                  </span>
                  <span className={a.amount}>
                    {price(order.total)}
                    <small data-refund={order.refund}>{paymentLabel(order)}</small>
                  </span>
                  <span className={a.status} data-state={order.status}>{order.status}</span>
                  <Icon name="down" size={17} />
                </button>
                {open && <div className={a.details}>
                  <OrderCard order={order} partners={data.partners} change={change} admin busy={busy} />
                </div>}
              </div>
            );
          })}
          {!orders.length && (
            <div className={a.empty}>
              <span><Icon name="orders" size={30} /></span>
              <h3>{query ? "No matching orders" : history ? "No recent orders" : filter === "All" ? "No current orders" : "No orders at this stage"}</h3>
              {query ? <button className={a.text} onClick={resetSearch}>Clear search</button>
                : !history && filter !== "All" ? <button className={a.text} onClick={() => setFilter("All")}>Show all orders</button>
                : <p>{history ? "Delivered and cancelled orders will appear here." : "New orders will appear here automatically."}</p>}
            </div>
          )}
          <div className={a.sync} data-offline={offline}>
            <span />{offline ? "Updates paused · Reconnecting" : `Updates every ${active.length ? 5 : 10} seconds`}
          </div>
        </section>

        <aside className={a.sidebar}>
          <PartnerRoster data={data} busy={busy} change={change} />
          <section className={a.panel} aria-label="Grocery catalog">
            <div className={a.heading}>
              <h2>Groceries <span>{groceries.length}</span></h2>
              <button className={a.text} onClick={manage}>View all <Icon name="arrow" size={16} /></button>
            </div>
            {!!groceries.length && (
              <div className={a.stockFilters} role="group" aria-label="Filter by stock">
                <button aria-pressed={stockFilter === "All"} onClick={() => setStockFilter("All")}>All items</button>
                <button aria-pressed={stockFilter === "Low stock"} onClick={() => setStockFilter("Low stock")}>
                  Low stock <span>{lowStock.length}</span>
                </button>
                <button aria-pressed={stockFilter === "Sold out"} onClick={() => setStockFilter("Sold out")}>
                  Sold out <span>{soldOut.length}</span>
                </button>
              </div>
            )}
            {!!groceries.length && stockFilter !== "All" && (
              <p aria-live="polite" className={a.stockHint}>
                {visible.length
                  ? stockFilter === "Low stock" ? `${LOW_STOCK} packs or fewer left. Select an item to restock.` : "Select an item to restock."
                  : stockFilter === "Low stock" ? "No items are low on stock." : "No items are sold out."}
              </p>
            )}
            {!groceries.length && <div className={a.empty}>
              <span><Icon name="bag" size={28} /></span>
              <h3>{query ? "No matching groceries" : "No groceries yet"}</h3>
              <button className={a.text} onClick={query ? resetSearch : add}>{query ? "Clear search" : "Add your first grocery"}</button>
            </div>}
            {visible.map(p => (
              <button key={p.id} className={a.item} onClick={() => edit(p)} aria-label={"Edit " + p.name}>
                <GroceryPhoto item={p} size={56} />
                <span>
                  {p.name}<small>{p.size}{p.unavailable && " · Hidden"}</small>
                  <StockLabel stock={p.stock} />
                </span>
                <strong>{price(p.price)}</strong>
                <Icon name="edit" size={16} />
              </button>
            ))}
          </section>
        </aside>
      </div>
    </div>
  );
}
