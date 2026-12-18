"use client";

import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import AdminHome from "./AdminHome";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useReducedMotion } from "motion/react";
import { LOW_STOCK, banners, categories, discountLabel, nextStatus, price, stockLimit, type Product, type StoreData } from "@/lib/catalog";
import { addToCart, clearCart, MAX_QUANTITY, removeOne, restoreCart, type Cart } from "@/redux/cartSlice";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { useStore } from "./useStore";
import { DeliveryLocation, useLiveLocation } from "./DeliveryLocation";
import StoreAdmin, { newGrocery, type Editor } from "./StoreAdmin";
import GroceryPhoto from "./GroceryPhoto";
import { Checkout, OrderCard, OrderList } from "./StoreOrders";
import OrderHistory, { type PastOrder } from "./OrderHistory";
import AddressBook from "./AddressBook";
import { repeatItems } from "@/lib/reorder";
import shop from "./Shopping.module.css";
import { MarketIcon as Icon } from "./MarketIcon";
import s from "./Storefront.module.css";

type Props = {
  initial: StoreData;
  userId: string;
  name: string;
  role: string;
  email: string;
  signOutAction: () => Promise<void>;
};

type Panel = "Track order" | "Profile" | "Order history" | "Saved addresses" | "Ongoing orders" | "Your cart" | "Delivery location" | "Categories" | "Saved items" | "Manage store" | "Checkout";

const categoryKeys = categories.map(item => item.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"));

function Hero({ shop, index, setIndex }: {
  shop: (category: number | null) => void;
  index: number;
  setIndex: (index: number) => void;
}) {
  const reduceMotion = useReducedMotion();
  const [hovered, setHovered] = useState(false);
  const stopped = !!reduceMotion;
  const current = banners[index];

  useEffect(() => {
    if (stopped || hovered) return;
    const timer = setInterval(() => {
      if (!document.hidden) setIndex((index + 1) % banners.length);
    }, 6500);
    return () => clearInterval(timer);
  }, [stopped, hovered, index, setIndex]);

  function select(next: number) {
    setIndex((next + banners.length) % banners.length);
  }

  return (
    <section className={s.hero} aria-label="Featured groceries" aria-roledescription="carousel"
      style={{ backgroundColor: current.color, "--tone": current.color } as CSSProperties}>
      <div className={s.photos}>
        {banners.map((banner, i) => (
          <Image key={banner.image} src={`/market/${banner.image}.webp`}
            unoptimized fill alt="" loading={i === 0 ? "eager" : "lazy"}
            fetchPriority={i === 0 ? "high" : "low"} data-active={i === index} />
        ))}
      </div>
      <div className={s.heroText} key={index}>
        <span className={s.kicker}><Icon name="leaf" size={17} />{current.tag}</span>
        <h1>{current.title}<br /><em>{current.accent}</em></h1>
        <button className={s.primary} onClick={() => shop(current.category)}
          onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
          onFocus={() => setHovered(true)} onBlur={() => setHovered(false)}>
          Shop now <Icon name="arrow" size={18} />
        </button>
      </div>
      <div className={s.dots}>
        {banners.map((banner, i) => (
          <button key={banner.image} aria-label={`Show ${banner.tag}`} aria-pressed={i === index}
            onClick={() => select(i)}><span /></button>
        ))}
      </div>
      <div className={s.controls}>
        <button aria-label="Previous banner" onClick={() => select(index - 1)}><Icon name="left" size={17} /></button>
        <button aria-label="Next banner" onClick={() => select(index + 1)}><Icon name="right" size={17} /></button>
      </div>
    </section>
  );
}

function Drawer({ title, close, children }: { title: Panel; close: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current!;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    node.showModal();
    return () => {
      node.close();
      document.body.style.overflow = overflow;
    };
  }, []);
  return (
    <dialog ref={dialog} className={s.drawer} aria-labelledby="panel-title" onCancel={event => {
        // A file input also dispatches "cancel" when its picker is dismissed.
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        close();
      }}
      onClick={(event) => { if (event.target === dialog.current) close(); }}>
      <div className={s.sheet}>
        <div className={s.sectionTitle}>
          <h2 id="panel-title">{title}</h2>
          <button className={s.icon} onClick={close} aria-label="Close panel"><Icon name="close" size={19} /></button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

function Quantity({ product }: { product: Product }) {
  const dispatch = useAppDispatch();
  const count = useAppSelector(state => state.cart[product.id] ?? 0);
  const limit = stockLimit(product);
  if (!limit && !count) return <b className={shop.sold}>Sold out</b>;
  return count ? (
    <div className={s.quantity}>
      <button aria-label={`Remove one ${product.name}`} onClick={() => dispatch(removeOne(product.id))}><Icon name="minus" size={15}/></button>
      <span>{count}</span>
      <button aria-label={`Add one ${product.name}`} disabled={count >= limit} onClick={() => dispatch(addToCart(product.id))}><Icon name="plus" size={15}/></button>
    </div>
  ) : (
    <button className={s.add} aria-label={`Add ${product.name} to cart`} onClick={() => dispatch(addToCart(product.id))}>
      <Icon name="plus" size={19} />
    </button>
  );
}

export default function Storefront({ initial, name, userId, role, email, signOutAction }: Props) {
  const [slide, setSlide] = useState(0);
  const [localPanel, setPanel] = useState<Panel | null>(null);
  const router = useRouter();
  const [repeatSummary, setRepeatSummary] = useState<{ added: number; notes: string[] } | null>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const params = useSearchParams();
  const selection = categoryKeys.indexOf(params.get("category") ?? "");
  const category = selection >= 0 ? selection : null;
  const [search, setSearch] = useState("");
  const [showAll, setShowAll] = useState(false);
  const dispatch = useAppDispatch();
  const cart = useAppSelector(state => state.cart);
  const [location, setLocation] = useState("");
  const [ready, setReady] = useState(false);
  const searchBar = useRef<HTMLInputElement>(null);
  const productList = useRef<HTMLElement>(null);
  const reduceMotion = useReducedMotion();
  const storageKey = "rapidcart:shop:" + userId;
  const { data, change, busy, error, offline, refresh, dismiss } = useStore(initial, storageKey);
  const { saved, admin, orders } = data;
  const trackingId = params.get("track");
  const tracked = trackingId ? orders.find(order => order.id === trackingId) : undefined;
  const cancelled = params.get("payment") === "cancelled";
  const panel = trackingId ? "Track order" : cancelled ? "Your cart" : localPanel;
  const dashboard = admin && params.get("view") !== "shop" && category === null;
  const products = data.products.filter(item => !item.unavailable);
  const orderCount = orders.filter(order => nextStatus(order.status)).length;
  const deliveries = admin ? [] : orders.filter(order => order.status === "Out for delivery" && order.partnerName);
  const enRoute = deliveries.length > 0;
  const unread = admin ? 0 : orders.reduce((total, order) => total + (order.chatUnread ?? 0), 0);
  const live = useLiveLocation(storageKey, ready, location);
  const destination = live.point || (live.pending ? "" : location);
  const deliveryLabel = live.point ? (live.town ? "Near " + live.town : live.point)
    : live.pending ? "Locating…" : location || "Set location";
  const [hideProblem, setHideProblem] = useState(false);
  const [redirecting, setRedirecting] = useState(false);

  function trackDelivery() {
    if (deliveries.length !== 1 || unread) return openPanel("Ongoing orders");
    const url = new URL(window.location.href);
    url.searchParams.set("track", deliveries[0].id);
    window.history.pushState(null, "", url.pathname + url.search);
    void refresh();
  }

  function closePanel() {
    if (redirecting || (panel === "Checkout" && busy)) return;
    if (panel === "Manage store" && editor) {
      if (!busy) { setEditor(null); dismiss(); }
      return;
    }
    openPanel(panel === "Checkout" ? "Your cart" : panel === "Saved addresses" ? "Profile" : null);
  }

  function openPanel(next: Panel | null) {
    if (trackingId || cancelled) {
      const url = new URL(window.location.href);
      url.searchParams.delete("track");
      url.searchParams.delete("payment");
      window.history.replaceState(null, "", url.pathname + url.search);
    }
    dismiss();
    setRepeatSummary(null);
    if (next === "Delivery location") setHideProblem(true);
    if (next && ["Ongoing orders", "Order history", "Manage store", "Checkout", "Your cart"].includes(next)) void refresh();
    setPanel(next);
  }

  const notice = (error || offline) && (
    <div className={s.notice} role="alert">
      <span>{error || "Couldn’t refresh the store. Retrying…"}</span>
      <button aria-label={error ? "Dismiss" : "Retry"} onClick={error ? dismiss : refresh}>
        {error ? <Icon name="close" size={16} /> : "Retry"}
      </button>
    </div>
  );

  useEffect(() => {
    function onHistoryChange() {
      setSearch("");
      setShowAll(false);
      setPanel(null);
      setEditor(null);
    }
    window.addEventListener("popstate", onHistoryChange);
    return () => window.removeEventListener("popstate", onHistoryChange);
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey || document.querySelector("dialog[open]")) return;
      if (event.target instanceof HTMLInputElement) return;
      event.preventDefault();
      searchBar.current?.focus();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    // Keep the first render identical on the server and in the browser.
    function restore() {
      try {
        const stored = JSON.parse(localStorage.getItem(storageKey) || "{}");
        const quantities: Cart = {};
        for (const { id } of initial.products) {
          const value = stored.cart?.[id];
          if (Number.isInteger(value) && value > 0 && value <= MAX_QUANTITY) quantities[id] = value;
        }
        dispatch(restoreCart(quantities));
        if (typeof stored.location === "string") setLocation(stored.location.slice(0, 180));
      } catch { /* Shopping still works when storage is disabled. */ }
      setReady(true);
    }
    restore();
  }, [dispatch, initial, storageKey]);

  useEffect(() => {
    if (!ready) return;
    try {
      const previous = JSON.parse(localStorage.getItem(storageKey) || "{}");
      const legacy = localStorage.getItem(storageKey + ":favorites-imported") ? undefined : previous.saved;
      localStorage.setItem(storageKey, JSON.stringify({ cart, location, saved: legacy }));
    }
    catch { /* Keep changes in memory for this visit. */ }
  }, [cart, location, ready, storageKey]);

  const query = search.trim().toLowerCase();
  const matches = products.filter(p =>
    (category === null || p.category === category) &&
    (!query || (p.name + " " + categories[p.category].name).toLowerCase().includes(query)));
  const visible = query || category !== null || showAll ? matches : matches.slice(0, 6);
  const inCart = products.filter((p) => cart[p.id]);
  const overLimit = inCart.some(p => cart[p.id] > stockLimit(p));
  const cartCount = inCart.reduce((total, p) => total + cart[p.id], 0);
  const subtotal = inCart.reduce((total, p) => total + p.price * cart[p.id], 0);
  const favorites = products.filter((p) => saved.includes(p.id));

  function repeat(order: PastOrder) {
    const { next, added, notes } = repeatItems(order.items, products, cart);
    if (added) dispatch(restoreCart(next));
    openPanel("Your cart");
    setRepeatSummary({ added, notes });
  }

  function orderPlaced(orderId: string) {
    dispatch(clearCart());
    // Navigation can unmount the store before its normal persistence effect runs.
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || "{}");
      localStorage.setItem(storageKey, JSON.stringify({ ...saved, cart: {} }));
    } catch { /* Storage may be disabled. The Redux cart is already empty. */ }
    openPanel(null);
    router.replace("/order-success/" + orderId);
  }

  function adjustCart() {
    const next: Cart = {};
    for (const p of inCart) {
      const count = Math.min(cart[p.id], stockLimit(p));
      if (count) next[p.id] = count;
    }
    dispatch(restoreCart(next));
    setRepeatSummary(null);
  }

  function toggleSaved(id: number) {
    void change({ action: "favorite", id, save: !saved.includes(id) });
  }

  function navigate(index: number | null, shop: boolean) {
    const url = new URL(window.location.href);
    url.searchParams.delete("track");
    url.searchParams.delete("payment");
    if (index === null) url.searchParams.delete("category");
    else url.searchParams.set("category", categoryKeys[index]);
    if (admin && shop) url.searchParams.set("view", "shop");
    else url.searchParams.delete("view");
    url.hash = "";
    if (url.href !== window.location.href) window.history.pushState(null, "", url.pathname + url.search);
    setPanel(null);
    setSearch("");
    setShowAll(false);
    setSlide(0);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function browse(next: number | null) {
    navigate(next, true);
    if (next !== null) return;
    setShowAll(true);
    requestAnimationFrame(() => {
      productList.current?.focus({ preventScroll: true });
      productList.current?.scrollIntoView({ block: "start", behavior: reduceMotion ? "instant" : "smooth" });
    });
  }

  function reset() { navigate(null, false); }

  function clearSearch() {
    setSearch("");
    searchBar.current?.focus();
  }

  function editGrocery(product: Product) {
    if (!admin) return;
    setEditor({ product, version: data.version });
    openPanel("Manage store");
  }

  function editLocation() {
    openPanel("Delivery location");
  }

  const locationButton = (
    <button className={s.location} onClick={editLocation} title={live.point || deliveryLabel} aria-label={destination ? (dashboard ? "Location, " : "Deliver to ") + deliveryLabel : "Set delivery location"}>
      <Icon name="pin" size={21} />
      <span><small>{dashboard ? "Your location" : `Delivery in ${data.minutes} min`}</small><strong><span>{deliveryLabel}</span><Icon name="down" size={14} /></strong></span>
    </button>
  );

  return (
    <div className={s.store} data-dashboard={dashboard} data-ready={ready} style={{ backgroundColor: banners[slide].wash }}>
      <header className={s.header}>
        <nav className={s.nav} aria-label="Store">
          <button onClick={reset} className={s.brand} aria-label="RapidCart home">
            <span><Icon name="bag" size={24} /></span>
            rapidcart<b>.</b>
          </button>
          {locationButton}
          <form className={s.search} role="search" onSubmit={(event) => {
            event.preventDefault();
            if (dashboard || category !== null) { searchBar.current?.blur(); return; }
            if (!query) { browse(null); return; }
            searchBar.current?.blur();
            productList.current?.focus({ preventScroll: true });
          }}>
            <Icon name="search" size={21} />
            <input ref={searchBar} type="search" aria-label={dashboard ? "Search orders and groceries" : "Search groceries"}
              placeholder={dashboard ? "Search orders or groceries..." : category === null ? "Search for groceries..." : "Search in " + categories[category].name + "..."}
              value={search} onChange={(event) => {
                setSearch(event.target.value);
                setShowAll(false);
                window.scrollTo({ top: 0, behavior: "instant" });
              }} onKeyDown={(event) => { if (event.key === "Escape") clearSearch(); }} />
            {search ? (
              <button type="button" aria-label="Clear search" onClick={clearSearch}>
                <Icon name="close" size={18} />
              </button>
            ) : <kbd>/</kbd>}
          </form>
          <div className={s.actions}>
            {admin && <button className={s.switchView} aria-label={dashboard ? "View shop" : "Dashboard"} onClick={() => navigate(null, dashboard)}>
              <Icon name={dashboard ? "store" : "grid"} size={17} /><span>{dashboard ? "View shop" : "Dashboard"}</span>
            </button>}
            {!dashboard && <button className={s.icon} aria-label={`Favorites, ${saved.length}`} title="Favorites"
              onClick={() => openPanel("Saved items")} data-loved={!!saved.length}>
              <Icon name="heart" size={21} />{!!saved.length && <span className={s.badge}>{saved.length}</span>}
            </button>}
            <button className={s.icon} aria-label={`Ongoing orders, ${orderCount}`} title="Ongoing orders" onClick={() => openPanel("Ongoing orders")}>
              <Icon name="orders" size={23} /><span aria-live="polite" className={s.badge}>{orderCount}</span>
            </button>
            <button className={s.icon} aria-label="My profile" title="My profile" onClick={() => openPanel("Profile")}><Icon name="user" /></button>
            {!dashboard && <button className={s.cart} onClick={() => openPanel("Your cart")} aria-label={`My cart, ${cartCount} ${cartCount === 1 ? "item" : "items"}`}>
              <Icon name="cart" size={20} /><span>My cart</span><b>{cartCount}</b>
            </button>}
          </div>
        </nav>
      </header>
      <main className={s.main}>
        {!panel && notice}
        <div className={s.utility} data-admin={admin && !dashboard}>
          {locationButton}
          {admin && !dashboard && <button className={s.manage} onClick={() => openPanel("Manage store")}>
            <Icon name="edit" size={16} />Manage store
          </button>}
        </div>
        {live.problem && !hideProblem && !query && (
          <div className={s.permission}>
            <Icon name="locate" size={20} />
            <span>{live.problem}</span>
            <button className={s.link} onClick={live.request}>Retry</button>
            <button className={s.link} onClick={editLocation}>Enter address</button>
            <button aria-label="Not now" onClick={() => setHideProblem(true)}><Icon name="close" size={17} /></button>
          </div>
        )}
        {(enRoute || unread > 0) && (
          <button className={s.trackingLink} onClick={trackDelivery}>
            <Icon name="orders" size={20} />
            <strong aria-live="polite">{unread ? unread + (unread === 1 ? " new message" : " new messages") : "Out for delivery"}</strong>
            <span>{enRoute ? "Track delivery" : "View order"} <Icon name="arrow" size={16} /></span>
          </button>
        )}
        {dashboard ? (
          <AdminHome data={data} query={query} busy={busy} offline={offline} change={change}
            add={() => editGrocery(newGrocery())} edit={editGrocery} manage={() => openPanel("Manage store")}
            resetSearch={clearSearch} />
        ) : <>
          {category !== null && (
            <section className={s.categoryIntro} style={{ backgroundColor: categories[category].tint }}>
              <div>
                <button className={s.link} onClick={() => navigate(null, true)}>
                  <Icon name="left" size={16} />Back to shop
                </button>
                <h1>{categories[category].name}</h1>
                <p aria-live="polite">{matches.length} {matches.length === 1 ? "item" : "items"}</p>
              </div>
              <Image src={`/market/category-${category}.webp`} width={190} height={190} unoptimized loading="eager" alt="" />
            </section>
          )}
          {!query && category === null && <>
            <Hero shop={browse} index={slide} setIndex={setSlide} />
            <section aria-label="Shop by category" className={s.categories}>
              <div className={s.sectionTitle}>
                <h2>Shop by category</h2>
                <button className={s.link} onClick={() => openPanel("Categories")}>View all <Icon name="arrow" size={16} /></button>
              </div>
              <div className={s.categoryGrid}>
                {categories.map((item, i) => (
                  <button key={item.name} onClick={() => browse(i)}>
                    <span className={s.tile} style={{ backgroundColor: item.tint }}>
                      <Image src={`/market/category-${i}.webp`} alt="" width={180} height={180} unoptimized />
                    </span>
                    {item.name}
                  </button>
                ))}
              </div>
            </section>
          </>}
          <section className={s.products} tabIndex={-1} ref={productList} aria-label="Products">
            <div className={s.sectionTitle}>
              <h2 aria-live="polite">{query ? `Search results (${matches.length})` : category !== null ? "All items" : showAll ? "All groceries" : "Popular right now"}</h2>
              {category !== null ? (
                <button className={s.link} onClick={() => openPanel("Categories")}>Categories <Icon name="grid" size={16} /></button>
              ) : query ? (
                <button className={s.link} onClick={() => browse(null)}>All groceries <Icon name="grid" size={16} /></button>
              ) : (
                <button className={s.link} aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
                  {showAll ? "Show less" : "View all"} <Icon name="arrow" size={16} />
                </button>
              )}
            </div>
            <div className={s.productGrid} data-featured={!query && category === null && !showAll}>
              {visible.map((item) => (
                <article key={item.id} className={s.product} data-sold={item.stock === 0}>
                  <div className={s.productPhoto}>
                    {item.original && <span className={s.discount}>{discountLabel(item.price, item.original)}</span>}
                    <button className={s.save} disabled={busy} aria-label={`${saved.includes(item.id) ? "Unsave" : "Save"} ${item.name}`} aria-pressed={saved.includes(item.id)} onClick={() => toggleSaved(item.id)}>
                      <Icon name="heart" size={19} />
                    </button>
                    <GroceryPhoto item={item} size={220} />
                  </div>
                  <h3>{item.name}</h3>
                  <p>{item.size}{item.stock !== undefined && item.stock > 0 && item.stock <= LOW_STOCK &&
                    <span className={shop.low}> · Only {item.stock} left</span>}</p>
                  <div className={s.buy}>
                    <span>{price(item.price)}{item.original && <del>{price(item.original)}</del>}</span>
                    <Quantity product={item} />
                  </div>
                </article>
              ))}
            </div>
            {!visible.length && <div className={s.empty}>
              <Icon name="search" size={32} />
              <h3>{query ? "No groceries found" : "No groceries available here yet"}</h3>
              {query && category !== null
                ? <button className={s.primary} onClick={clearSearch}>Show all in {categories[category].name}</button>
                : <button className={s.primary} onClick={() => browse(null)}>Browse all groceries</button>}
            </div>}
          </section>
        </>}
      </main>

      {panel && (
        <Drawer key={panel} title={panel} close={closePanel}>
          {notice}
          {panel === "Profile" && (
            <>
              <div className={s.identity}>
                <span><Icon name="user" size={25} /></span>
                <div><h3>{name}</h3><p>{email}</p><p>{role} account</p></div>
              </div>
              {admin && <button className={s.row} onClick={() => openPanel("Manage store")}>
                <Icon name="edit" /><span>Manage store</span><Icon name="right" size={17} />
              </button>}
              <button className={s.row} onClick={editLocation}>
                <Icon name="pin" /><span>{deliveryLabel}</span><Icon name="right" size={17} />
              </button>
              {!admin && <>
                <button className={s.row} onClick={() => openPanel("Saved addresses")}>
                  <Icon name="pin" /><span>Saved addresses</span><Icon name="right" size={17} />
                </button>
                <button className={s.row} onClick={() => openPanel("Order history")}>
                  <Icon name="history" /><span>Order history</span><Icon name="right" size={17} />
                </button>
              </>}
              {!dashboard && <button className={s.row} onClick={() => openPanel("Saved items")}>
                <Icon name="heart" /><span>Saved items ({saved.length})</span><Icon name="right" size={17} />
              </button>}
              <button className={s.row} onClick={() => openPanel("Ongoing orders")}>
                <Icon name="orders" /><span>Ongoing orders ({orderCount})</span><Icon name="right" size={17} />
              </button>
              <form action={signOutAction}>
                <button type="submit" className={s.row}><Icon name="logout" /><span>Sign out</span></button>
              </form>
            </>
          )}
          {panel === "Saved addresses" && !admin && (
            <AddressBook mode="profile" value={destination} onSelect={value => {
              live.stop();
              setLocation(value);
              setHideProblem(true);
            }} />
          )}
          {panel === "Order history" && !admin && <OrderHistory repeat={repeat} />}
          {panel === "Delivery location" && (
            <DeliveryLocation live={live} manual={location} save={value => { setLocation(value); openPanel(null); }} />
          )}
          {panel === "Manage store" && admin && (
            <StoreAdmin data={data} busy={busy} change={change} editor={editor}
              setEditor={value => { dismiss(); setEditor(value); }} orders={() => openPanel("Ongoing orders")} />
          )}
          {panel === "Checkout" && (
            <>
              <button className={s.link} disabled={redirecting || busy} onClick={() => openPanel("Your cart")}><Icon name="left" size={15} /> Back to cart</button>
              <Checkout data={data} items={inCart.map(p => ({ id: p.id, quantity: cart[p.id] }))}
                destination={destination} change={change} busy={busy} done={orderPlaced} userId={userId} onRedirecting={setRedirecting} />
            </>
          )}
          {panel === "Categories" && (
            <>
              <button className={s.row} onClick={() => browse(null)}><Icon name="grid" /><span>All groceries</span><Icon name="right" size={16} /></button>
              {categories.map((item, i) => (
                <button key={item.name} className={s.row} onClick={() => browse(i)}>
                  <Image src={`/market/category-${i}.webp`} alt="" width={46} height={46} unoptimized />
                  <span>{item.name}</span><Icon name="right" size={16} />
                </button>
              ))}
            </>
          )}
          {panel === "Track order" && (
            <>
              {tracked ? (
                <div className={s.orderList}>
                  <OrderCard order={tracked} admin={admin} partners={data.partners}
                    busy={busy} change={change} repeat={admin ? undefined : repeat} />
                </div>
              ) : <p className={s.empty} role="status">This order is no longer in your recent orders.</p>}
              <button className={s.primary} onClick={() => openPanel("Ongoing orders")}>View all orders</button>
            </>
          )}
          {panel === "Ongoing orders" && (
            <>
              {admin && <p className={s.queue}>Store orders · All customers</p>}
              {!admin && <button className={shop.historyLink} onClick={() => openPanel("Order history")}>
                <Icon name="history" size={17} />Order history<Icon name="right" size={15} />
              </button>}
              <OrderList orders={orders} partners={data.partners} admin={admin} busy={busy} change={change} repeat={admin ? undefined : repeat} />
              <button className={s.primary} onClick={() => openPanel(null)}>{dashboard ? "Back to dashboard" : "Continue shopping"}</button>
            </>
          )}

          {(panel === "Your cart" || panel === "Saved items") && (
            <>
              {panel === "Your cart" && cancelled && <p role="status" className={shop.summary}>Card checkout closed. Your cart is saved.</p>}
              {panel === "Your cart" && data.pendingCheckout && (
                <div className={shop.summary}>
                  <p>You have a card checkout in progress. Check it before placing another order.</p>
                  <a className={s.link} href={`/payment/${data.pendingCheckout}`}>Review payment <Icon name="arrow" size={16} /></a>
                </div>
              )}
              {panel === "Your cart" && repeatSummary && (
                <section role="status" className={shop.summary}>
                  <strong>{repeatSummary.added
                    ? `Added ${repeatSummary.added} ${repeatSummary.added === 1 ? "item" : "items"} at today’s prices`
                    : "No more items could be added"}</strong>
                  {repeatSummary.notes.map(note => <p key={note}>{note}</p>)}
                </section>
              )}
              {(panel === "Your cart" ? inCart : favorites).map((item) => (
                <div className={s.row} key={item.id}>
                  <GroceryPhoto item={item} size={61} />
                  <div>
                    <h3>{item.name}</h3><p>{item.size} · {price(item.price)}</p>
                    {item.stock !== undefined && (item.stock <= LOW_STOCK || cart[item.id] > item.stock) &&
                      (item.stock > 0 || !!cart[item.id]) && (
                      <small className={shop.low}>{item.stock ? `Only ${item.stock} left` : "Sold out"}</small>
                    )}
                  </div>
                  {panel === "Saved items" && (
                    <button className={s.save} disabled={busy} aria-pressed="true" aria-label={`Unsave ${item.name}`} onClick={() => toggleSaved(item.id)}>
                      <Icon name="heart" size={17} />
                    </button>
                  )}
                  <Quantity product={item} />
                </div>
              ))}
              {panel === "Your cart" && !!inCart.length && (
                <div className={s.total}><span>Subtotal</span><strong>{price(subtotal)}</strong></div>
              )}
              {panel === "Your cart" && !!inCart.length && (
                overLimit ? <section className={shop.adjust}>
                  <p role="alert">Some items have fewer packs available. Update the cart to remove sold-out items and reduce excess quantities.</p>
                  <button className={s.primary} onClick={adjustCart}>Update quantities</button>
                </section> :
                <button className={s.primary} disabled={busy || offline || !!data.pendingCheckout || inCart.length > 100} onClick={() => openPanel("Checkout")}>
                  Review order <Icon name="arrow" size={16} />
                </button>
              )}
              {panel === "Your cart" && inCart.length > 100 && <p role="alert">Choose up to 100 different groceries per order.</p>}
              {!(panel === "Your cart" ? inCart : favorites).length && (
                <div className={s.empty}>
                  <Icon name={panel === "Your cart" ? "cart" : "heart"} size={38} />
                  <h3>{panel === "Your cart" ? "Your cart is empty" : "No saved items yet"}</h3>
                  <p>{panel === "Your cart" ? "Add groceries using the + button." : "Tap the heart on a product to save it here."}</p>
                </div>
              )}
              <button className={s.link} onClick={() => openPanel(null)}>Continue shopping</button>
            </>
          )}
        </Drawer>
      )}
    </div>
  );
}
