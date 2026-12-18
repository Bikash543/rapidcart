import Image from "next/image";
import { paymentLabel, price, type GroceryOrder, type StoreData } from "@/lib/catalog";
import { MarketIcon as Icon } from "./MarketIcon";
import { useDeliveryTracking } from "./useDeliveryTracking";
import DeliveryChat from "./DeliveryChat";
import type { Change } from "./useStore";
import s from "./PartnerHome.module.css";

type Props = {
  data: StoreData;
  change: Change;
  busy: boolean;
  offline: boolean;
  name: string;
  signOutAction: () => Promise<void>;
};

function orderNumber(order: GroceryOrder) {
  return "#" + order.id.slice(0, 7).toUpperCase();
}

function Manifest({ order }: { order: GroceryOrder }) {
  const count = order.items.reduce((sum, item) => sum + item.quantity, 0);
  return (
    <details className={s.manifest}>
      <summary><Icon name="bag" size={17} />{count} {count === 1 ? "item" : "items"}<Icon name="down" size={15} /></summary>
      <ul>{order.items.map(item =>
        <li key={item.id}>{item.quantity} × {item.name} · {item.size}</li>
      )}</ul>
    </details>
  );
}

function Delivery({ order, change, busy, tracker }: Pick<Props, "change" | "busy"> & {
  order: GroceryOrder;
  tracker: ReturnType<typeof useDeliveryTracking>;
}) {
  const { id, phone, address, customer, accepted } = order;
  const enRoute = order.status === "Out for delivery";
  const prepaid = order.payment === "stripe";
  const sharing = tracker.sharing === id;
  const otherTrip = !!tracker.sharing && !sharing;
  const message = tracker.feedback.id === id ? tracker.feedback.text : "";

  return (
    <article className={s.card}>
      <div className={s.head}>
        <h3>{orderNumber(order)}</h3>
        <span className={s.badge} data-stage={enRoute ? "road" : accepted ? "pickup" : "new"}>
          {enRoute ? "Out for delivery" : accepted ? "Awaiting pickup" : "New assignment"}
        </span>
      </div>
      <div className={s.amount}>
        <Manifest order={order} />
        <div>
          <small>{paymentLabel(order)}</small>
          <strong>{price(order.total)}</strong>
          {prepaid && <small className={s.prepaid}>No cash due</small>}
        </div>
      </div>
      {!accepted ? (
        <>
          <p className={s.hint}>Customer details will appear after you accept.</p>
          <div className={s.actions}>
            <button className={s.secondary} disabled={busy} onClick={() => {
              if (window.confirm("Decline this delivery and return it to the store?")) void change({ action: "decline", id });
            }}>Decline</button>
            <button className={s.primary} disabled={busy} onClick={() => change({ action: "accept", id })}>
              Accept delivery <Icon name="arrow" size={17} />
            </button>
          </div>
        </>
      ) : (
        <>
          <div className={s.destination}>
            <Icon name="pin" size={19} />
            <div>
              <strong>{customer}</strong>
              <p>{address}</p>
              <div className={s.links}>
                {phone && <a href={"tel:" + phone}>Call customer</a>}
                {address && <a href={"https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(address)}
                  target="_blank" rel="noreferrer">Directions <Icon name="arrow" size={14} /></a>}
              </div>
            </div>
          </div>
          <DeliveryChat order={order} courier />
          {enRoute && <div className={s.share} data-on={sharing}>
            <div>
              <Icon name="locate" size={19} />
              <p role="status">{otherTrip ? "Stop sharing on the other delivery to switch."
                : message || "Share your location with the customer and store during this trip."}</p>
            </div>
            <button disabled={otherTrip} className={s.secondary}
              onClick={() => sharing ? tracker.stop() : tracker.start(id)}>
              {sharing ? "Stop sharing" : "Share live location"}
            </button>
          </div>}
          {enRoute ? (
            <button className={s.primary} disabled={busy} onClick={() => {
              const confirmation = prepaid
                ? "This order is paid. Have you handed it to the customer?"
                : "Have you handed over the order and collected " + price(order.total) + "?";
              if (window.confirm(confirmation)) {
                void change({ action: "status", id, status: "Delivered" });
              }
            }}>Mark delivered <Icon name="arrow" size={17} /></button>
          ) : (
            <>
              <p className={s.hint}>Start after you pick up the packed order.</p>
              <button className={s.primary} disabled={busy} onClick={() => change({ action: "status", id, status: "Out for delivery" })}>
                Start delivery <Icon name="arrow" size={17} />
              </button>
            </>
          )}
        </>
      )}
    </article>
  );
}

export default function PartnerHome({ data, busy, change, name, offline, signOutAction }: Props) {
  const approved = data.courier?.approved;
  const orders = approved ? data.orders : [];
  const incoming = orders.filter(order => order.status === "Packing" && !order.accepted);
  const active = orders.filter(order => order.accepted && (order.status === "Packing" || order.status === "Out for delivery"));
  const recent = orders.filter(order => order.status === "Delivered" || order.status === "Cancelled");
  const tracker = useDeliveryTracking(active);

  return (
    <>
      <header className={s.top}>
        <div className={s.nav}>
          <div className={s.brand}><span><Icon name="bag" size={23} /></span>rapidcart<b>.</b></div>
          <span className={s.name}><Icon name="user" size={18} /><span>{name}</span></span>
          <form action={async () => {
            await tracker.stop();
            await signOutAction();
          }}>
            <button className={s.signOut}><Icon name="logout" size={17} />Sign out</button>
          </form>
        </div>
      </header>
      <main className={s.main}>
        <section className={s.banner}>
          <Image src="/market/groceries.webp" fill unoptimized alt="" loading="eager" />
          <span className={s.kicker}><Icon name="orders" size={16} />Delivery partner</span>
          <h1>{approved ? "My deliveries" : "Waiting for approval"}</h1>
          {approved && <p>{incoming.length} new · {active.length} in progress</p>}
        </section>
        {approved ? (
          <div className={s.columns}>
            <div>
              <section aria-label="In progress">
                <h2>In progress <span>{active.length}</span></h2>
                {!active.length && <div className={s.empty}>
                  <span><Icon name="pin" size={26} /></span>
                  <h3>No active deliveries</h3>
                  <p>Accepted orders will appear here for pickup.</p>
                </div>}
                {active.map(order => <Delivery key={order.id} order={order} change={change} busy={busy} tracker={tracker} />)}
              </section>
              <section className={s.recent} aria-label="Recent deliveries">
                <h2>Recent deliveries <span>{recent.length}</span></h2>
                <div className={s.card}>
                  {recent.length === 0 && <p className={s.hint}>Your completed and cancelled trips will appear here.</p>}
                  {recent.map(order => (
                    <div className={s.row} key={order.id}>
                      <strong>{orderNumber(order)}</strong>
                      <span className={s.badge} data-stage={order.status}>{order.status}</span>
                      <span className={s.tripTotal}>{price(order.total)}<small>{paymentLabel(order)}</small></span>
                    </div>
                  ))}
                </div>
              </section>
            </div>
            <section className={s.new} data-assigned={!!incoming.length} aria-label="New assignments">
              <h2>New assignments <span>{incoming.length}</span></h2>
              {!incoming.length && <div className={s.empty}>
                <span><Icon name="orders" size={26} /></span>
                <h3>No new assignments</h3>
                <p>New orders from the store will appear here.</p>
              </div>}
              {incoming.map(order => <Delivery key={order.id} order={order} change={change} busy={busy} tracker={tracker} />)}
            </section>
          </div>
        ) : (
          <div className={s.empty}>
            <span><Icon name="clock" size={26} /></span>
            <h2>Account review in progress</h2>
            <p>A store admin needs to approve your account before you can receive deliveries.</p>
          </div>
        )}
        <p className={s.sync} data-offline={offline}>
          {offline ? "Reconnecting to the store…" : "Updates automatically"}
        </p>
      </main>
    </>
  );
}
