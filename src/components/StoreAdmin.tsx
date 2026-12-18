"use client";

import Image from "next/image";
import { useState } from "react";
import GroceryPhoto from "./GroceryPhoto";
import { LOW_STOCK, MAX_STOCK, categories, discountLabel, OTHER_CATEGORY, photoUrl, price, productPhoto, type Product, type StoreData } from "@/lib/catalog";
import type { Change } from "./useStore";
import { MarketIcon as Icon } from "./MarketIcon";
import s from "./Storefront.module.css";
import a from "./AdminHome.module.css";

type AdminProps = { data: StoreData; change: Change; busy: boolean; orders: () => void };
export type Editor = { product: Product; version: number };

export function StockLabel({ stock }: Pick<Product, "stock">) {
  if (stock === undefined) return null;
  return (
    <span className={a.stockLabel} data-level={stock === 0 ? "empty" : stock <= LOW_STOCK ? "low" : "normal"}>
      {stock === 0 ? "Sold out" : stock <= LOW_STOCK ? `Low stock · ${stock} left` : `${stock} in stock`}
    </span>
  );
}

export function newGrocery(): Product {
  return { id: -1, name: "", price: 0, category: OTHER_CATEGORY, size: "" };
}

function EditorForm({ editor, close, change, data, busy }: Omit<AdminProps, "orders"> & {
  editor: Editor; close: (message?: string) => void;
}) {
  const { product, version } = editor;
  const creating = product.id === -1;
  const [upload, setUpload] = useState("");
  const [reading, setReading] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [generate, setGenerate] = useState(creating);
  const [name, setName] = useState(product.name);
  const [category, setCategory] = useState(product.category);
  const [current, setCurrent] = useState(product.price ? String(product.price) : "");
  const [stock, setStock] = useState(String(product.stock ?? ""));
  const [previous, setPrevious] = useState(product.original ? String(product.original) : "");
  const [link, setLink] = useState(photoUrl(product.image));
  const [loaded, setLoaded] = useState("");
  const [failed, setFailed] = useState("");
  const url = photoUrl(link);
  const hasLink = !!link.trim();
  const replaceLink = hasLink && url !== product.image;
  const clearLink = !hasLink && !upload && !!photoUrl(product.image);
  const linkError = hasLink && (!url || failed === url);
  const invalidPrice = !!previous && !!current && Number(previous) < Number(current);
  const discount = discountLabel(Number(current), Number(previous));
  const quantity = stock === "" ? undefined : Number(stock);
  const invalidStock = quantity !== undefined && (!Number.isInteger(quantity) || quantity < 0 || quantity > MAX_STOCK);
  const stockChanged = !creating && data.products.find(item => item.id === product.id)?.stock !== product.stock;
  const disabled = reading || busy || !!photoError || invalidPrice || invalidStock || stockChanged || version !== data.version ||
    (replaceLink && (!url || loaded !== url || linkError));
  const fallback = creating ? `/market/category-${category}.webp`
    : clearLink || (failed && failed === product.image) ? productPhoto({ ...product, category, image: undefined })
    : productPhoto(product);
  const preview = upload || (url && !linkError ? url : fallback);
  const automatic = !upload && !hasLink && generate;

  function changeLink(value: string) {
    setLink(value);
    setUpload("");
    setPhotoError("");
    if (photoUrl(value) !== url) {
      setFailed("");
      setLoaded("");
    }
  }

  function readPhoto(file?: File) {
    // Dismissing the file chooser must preserve the selected photo and draft.
    if (!file) return;
    setPhotoError("");
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 2 * 1024 * 1024) {
      setPhotoError("Select a JPEG, PNG or WebP up to 2 MB.");
      return;
    }
    setReading(true);
    const reader = new FileReader();
    reader.onload = () => {
      changeLink("");
      setUpload(String(reader.result));
    };
    reader.onerror = () => setPhotoError("Choose a different photo.");
    reader.onloadend = () => setReading(false);
    reader.readAsDataURL(file);
  }

  return (
    <form className={s.editor} onSubmit={async event => {
      event.preventDefault();
      if (disabled) return;
      const fields = new FormData(event.currentTarget);
      const original = Number(previous);
      const success = await change({
        action: "product", version, upload: upload || undefined, imageUrl: replaceLink ? url : clearLink ? null : undefined,
        generate: automatic, expectedStock: product.stock,
        product: { id: product.id, name, category, size: String(fields.get("size")), price: Number(current), stock: quantity,
          original: original > Number(current) ? original : undefined, unavailable: !fields.has("available") },
      });
      if (success) close(automatic && data.canGenerate ? "Grocery saved. Photo requested." : "Grocery saved.");
    }}>
      <button className={s.link} type="button" disabled={busy} onClick={() => close()}><Icon name="left" size={16} /> All groceries</button>
      <h3>{creating ? "New grocery" : "Edit grocery"}</h3>
      <div className={s.photoField}>
        <Image key={preview} loading="eager" unoptimized width={88} height={88} alt="Grocery preview" src={preview}
          referrerPolicy="no-referrer"
          onLoad={() => { if (url && preview === url) setLoaded(url); }}
          onError={() => {
            if (url && preview === url) setFailed(url);
            else if (upload) setPhotoError("This file is not a readable image.");
          }} />
        <div>
          <label className={s.pickPhoto}>
            {upload ? "Replace photo" : "Upload photo"}
            <input type="file" aria-label="Upload photo" accept="image/jpeg,image/png,image/webp"
              disabled={reading || busy} onChange={event => {
                readPhoto(event.target.files?.[0]);
                event.target.value = "";
              }} />
          </label>
          <small>JPG, PNG or WebP · Up to 2 MB</small>
          {(upload || photoError || clearLink || replaceLink) && <button type="button" className={s.link}
            onClick={() => changeLink(photoUrl(product.image))}>Reset photo</button>}
        </div>
      </div>
      <label>Image URL
        <input type="url" value={link} placeholder="https://example.com/grocery.jpg" maxLength={2048}
          autoComplete="off" disabled={reading || busy} spellCheck={false}
          onChange={event => changeLink(event.target.value)} />
      </label>
      {photoError && <p role="alert">{photoError}</p>}
      {linkError && <p role="alert">{url ? "Image unavailable. Try another direct link or upload a photo."
        : "Enter a direct HTTPS image link."}</p>}
      {!linkError && replaceLink && loaded !== url && <p>Checking the photo…</p>}
      {!upload && !hasLink && !creating && data.canGenerate && (
        <label className={s.check}><input type="checkbox" checked={generate}
          onChange={event => setGenerate(event.target.checked)} /> Generate a new photo from the name</label>
      )}
      {!upload && !hasLink && (creating || generate || (!data.canGenerate && product.id >= 16 && !product.image)) &&
        <p>{data.canGenerate ? "Automatic photos use the grocery name and OpenAI’s image API. Image charges apply."
          : "Without a photo, this item uses its category image."}</p>}
      <label>Grocery name<input required maxLength={80} value={name} placeholder="e.g. Red grapes"
        onChange={event => setName(event.target.value)} /></label>
      <div className={s.fields}>
        <label>Category<select value={category} onChange={event => setCategory(Number(event.target.value))}>
          {categories.map((c, index) => <option key={c.name} value={index}>{c.name}</option>)}
        </select></label>
        <label>Pack size<input name="size" maxLength={40} required defaultValue={product.size} placeholder="500 g" /></label>
      </div>
      <div className={s.fields}>
        <label>Previous price (Rs.)<input type="number" name="original" min="1" max="1000000"
          placeholder="Optional" value={previous} onChange={event => setPrevious(event.target.value)} /></label>
        <label>Current price (Rs.)<input type="number" name="price" min="1" max="1000000" required
          placeholder="Selling price" value={current} onChange={event => setCurrent(event.target.value)} /></label>
      </div>
      {invalidPrice && <p role="alert">Previous price must be at least the current price, or leave it blank.</p>}
      {discount && <output className={s.savings}>
        <strong>{discount}</strong> Customers save {price(Number(previous) - Number(current))}
      </output>}
      <div className={a.stockField}>
        <label htmlFor="grocery-stock">Stock quantity</label>
        <input id="grocery-stock" name="stock" type="number" inputMode="numeric" min="0" max={MAX_STOCK} step="1"
          value={stock} placeholder="Unlimited" onChange={event => setStock(event.target.value)}
          aria-invalid={invalidStock} aria-describedby="stock-hint" />
        {invalidStock ? <p id="stock-hint" role="alert">Enter a whole number from 0 to 999,999.</p>
          : <p id="stock-hint">Enter the number of packs. Leave blank for unlimited stock or enter 0 for sold out.</p>}
      </div>
      <label className={s.check}><input type="checkbox" name="available" defaultChecked={!product.unavailable} /> Show in shop</label>
      {stockChanged && version === data.version && <p role="alert">Stock changed while you were editing. Reopen this grocery to see the latest quantity.</p>}
      {version !== data.version && <p role="alert">The catalog changed. Reopen this grocery to edit the latest version.</p>}
      <div className={s.editorActions}>
        <button type="button" className={s.cancelEdit} disabled={busy} onClick={() => close()}>Cancel</button>
        <button className={s.primary} disabled={disabled}>{busy ? "Saving…" : "Save grocery"}</button>
      </div>
      {!creating && <button className={s.danger} disabled={busy || stockChanged || version !== data.version} type="button" onClick={async () => {
        if (window.confirm("Remove " + product.name + " from the store?") &&
          await change({ action: "delete", id: product.id, version, expectedStock: product.stock })) close("Grocery removed.");
      }}>Delete grocery</button>}
    </form>
  );
}

export default function StoreAdmin({ data, change, busy, orders, editor, setEditor }: AdminProps & {
  editor: Editor | null;
  setEditor: (value: Editor | null) => void;
}) {
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState("");
  const matches = data.products.filter(p => p.name.toLowerCase().includes(query.trim().toLowerCase()));
  function edit(product: Product) {
    setEditor({ product, version: data.version });
    setMessage("");
  }
  if (editor) return <EditorForm data={data} editor={editor} change={change} busy={busy}
    close={message => { setEditor(null); setMessage(message || ""); }} />;

  return (
    <div className={s.admin}>
      <form className={s.estimate} key={data.minutes} onSubmit={async event => {
        event.preventDefault();
        const minutes = Number(new FormData(event.currentTarget).get("minutes"));
        if (await change({ action: "delivery", minutes, version: data.version })) setMessage("Delivery time updated for new orders.");
      }}>
        <label htmlFor="eta"><Icon name="clock" size={18} /> Estimated delivery</label>
        <div><input id="eta" name="minutes" type="number" min="1" max="1440" required defaultValue={data.minutes} />
          <span>minutes</span><button disabled={busy} className={s.primary}>Update</button>
        </div>
      </form>
      <button onClick={orders} className={s.row}><Icon name="orders" /><span>Manage orders</span><Icon name="right" size={16} /></button>
      <div className={s.tools}>
        <h3>Groceries ({data.products.length})</h3>
        <button className={s.primary} onClick={() => edit(newGrocery())}>
          <Icon name="plus" size={17} />Add grocery</button>
      </div>
      {message && <p role="status">{message}</p>}
      <input type="search" placeholder="Find a grocery" aria-label="Find a grocery" value={query}
        onChange={event => setQuery(event.target.value)} />
      {!matches.length && <p>No matching groceries.</p>}
      {matches.map(p => (
        <button key={p.id} className={s.row} onClick={() => edit(p)} aria-label={"Edit " + p.name}>
          <GroceryPhoto item={p} size={52} />
          <div><h3>{p.name}</h3><p>{price(p.price)} {p.original && <><del>{price(p.original)}</del> <strong>{discountLabel(p.price, p.original)}</strong></>} · {p.size}{p.unavailable ? " · Hidden" : ""}</p>
            <StockLabel stock={p.stock} />
            {p.photoJob ? <p>Generating photo…</p> : p.photoFailed ? <p>Photo failed · Edit to retry</p> : p.id >= 16 && !p.image ? <p>Category photo · Edit to replace</p> : null}</div>
          <Icon name="edit" size={17} />
        </button>
      ))}
    </div>
  );
}
