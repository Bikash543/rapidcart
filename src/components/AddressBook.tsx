"use client";

import { useEffect, useEffectEvent, useId, useRef, useState, type FormEvent } from "react";
import { addressLabels, maxAddresses, type AddressBookData, type AddressChange, type SavedAddress } from "@/lib/addresses";
import { MarketIcon as Icon } from "./MarketIcon";
import s from "./AddressBook.module.css";

type Props = {
  value: string;
  mode: "checkout" | "profile";
  onSelect: (address: string) => void;
  allowDefault?: boolean;
  onEditing?: (editing: boolean) => void;
};

const endpoint = "/api/store/addresses";

export default function AddressBook({ value, mode, onSelect, onEditing, allowDefault = false }: Props) {
  const checkout = mode === "checkout";
  const [open, setOpen] = useState(!checkout);
  const [book, setBook] = useState<AddressBookData | null>(null);
  const [draft, setDraft] = useState<SavedAddress | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [stale, setStale] = useState(false);
  const [notice, setNotice] = useState("");
  const saving = useRef(false);
  const latestValue = useRef(value);
  useEffect(() => { latestValue.current = value; }, [value]);
  const panelId = useId();
  const toggle = useRef<HTMLButtonElement>(null);
  const editor = useRef<HTMLFormElement>(null);
  const entries = book?.addresses ?? [];
  const current = value.trim();
  const canSave = checkout && current.length >= 4 && current.length <= 180 &&
    !entries.some(entry => entry.address.toLowerCase() === current.toLowerCase());

  // Inspect the latest checkout value after the request, including edits made while it loaded.
  const selectDefault = useEffectEvent((data: AddressBookData) => {
    const preferred = data.addresses.find(entry => entry.isDefault);
    if (checkout && allowDefault && !value && preferred) onSelect(preferred.address);
  });

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(endpoint, {
          cache: "no-store", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
        });
        const data = await response.json();
        if (controller.signal.aborted) return;
        if (!response.ok) {
          setError(data.message || "Couldn’t load saved addresses.");
          return;
        }
        setBook(data);
        if (reload === 0) selectDefault(data);
      } catch {
        if (!controller.signal.aborted) setError("Couldn’t load saved addresses. Check your connection.");
      }
    }
    void load();
    return () => controller.abort();
  }, [reload]);

  function refresh() {
    onEditing?.(false);
    setBook(null);
    setDraft(null);
    setError("");
    setStale(false);
    setNotice("");
    setReload(n => n + 1);
  }

  function choose(address: string) {
    onSelect(address);
    if (checkout) {
      setOpen(false);
      toggle.current?.focus();
    } else setNotice("Delivery address selected.");
  }

  function edit(entry?: SavedAddress) {
    onEditing?.(true);
    setNotice("");
    setError("");
    setDraft(entry ?? {
      id: "", name: "", label: entries.length ? "Other" : "Home",
      address: canSave ? current : "", isDefault: !entries.length,
    });
    requestAnimationFrame(() => {
      editor.current?.scrollIntoView({ block: "nearest" });
      editor.current?.querySelector("textarea")?.focus({ preventScroll: true });
    });
  }

  async function update(change: AddressChange) {
    if (!book || saving.current || stale) return;
    saving.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...change, version: book.version }), signal: AbortSignal.timeout(12000),
      });
      const data = await response.json();
      if (!response.ok) {
        setStale(response.status === 409);
        setError(data.message || "Couldn’t save this change.");
        return;
      }
      setBook(data);
      setDraft(null);
      onEditing?.(false);
      if (!checkout && (change.action === "delete" || change.action === "edit")) {
        const previous = entries.find(item => item.id === change.id);
        if (previous && previous.address === latestValue.current) {
          onSelect(change.action === "edit" ? change.address : "");
        }
      }
      if (change.action === "default") setNotice("Default address updated.");
      else if (change.action === "delete") setNotice("Address deleted.");
      else if (checkout && "address" in change) choose(change.address.trim());
      else setNotice("Address saved.");
    } catch {
      setError("Couldn’t confirm the update. Reload your saved addresses.");
      setStale(true);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft) return;
    const address = draft.address.trim().replace(/[\r\n]+/g, ", ");
    if (address.length < 4 || address.length > 180) {
      setError("Enter a delivery address or pin between 4 and 180 characters.");
      return;
    }
    void update({ ...draft, address, action: draft.id ? "edit" : "add" });
  }

  return (
    <section className={s.book} aria-label="Address book">
      {checkout ? <button type="button" ref={toggle} className={s.toggle} aria-label="Saved addresses"
        aria-expanded={open} aria-controls={panelId} onClick={() => { setOpen(!open); onEditing?.(!open && !!draft); }} disabled={busy}>
        <Icon name="pin" size={18} />Saved addresses
        {book && <span>{entries.length}</span>}
        <Icon name="down" size={17} />
      </button> : (
        <div className={s.intro}><Icon name="pin" size={17} />Delivery locations
          {book && <small>{entries.length} of {maxAddresses}</small>}
        </div>
      )}
      <div className={s.content} id={panelId} hidden={!open}>
        {!book && !error && <div className={s.help}>Loading addresses…</div>}
        {book && !draft && (
          <>
            {!entries.length && <div className={s.help}>Save a delivery address or pin for your next order.</div>}
            {entries.map(entry => {
              const title = entry.name || entry.label;
              const selected = current === entry.address;
              return (
                <div key={entry.id} className={s.entry} data-selected={selected}>
                  <button type="button" className={s.select} disabled={busy} aria-label={"Use " + title}
                    aria-pressed={selected} onClick={() => choose(entry.address)}>
                    <span className={s.summary}>
                      <strong>{title}</strong>
                      {entry.name && entry.label !== "Other" && <small>{entry.label}</small>}
                      {entry.isDefault && <span className={s.tag}>Default</span>}
                    </span>
                    <span className={s.details}>{entry.address}</span>
                    <span className={s.pick}>{selected ? "Selected" : "Use address"} <Icon name="right" size={14} /></span>
                  </button>
                  {!checkout && <div className={s.options}>
                    {!entry.isDefault && <button type="button" disabled={busy || stale}
                      aria-label={"Make " + title + " default"} onClick={() => update({ action: "default", id: entry.id })}>Make default</button>}
                    <button type="button" disabled={busy || stale} aria-label={"Edit " + title}
                      onClick={() => edit(entry)}>Edit</button>
                    <button type="button" disabled={busy || stale} aria-label={"Delete " + title}
                      className={s.remove} onClick={() => {
                        if (window.confirm("Delete the saved address “" + title + "”?")) void update({ action: "delete", id: entry.id });
                      }}>Delete</button>
                  </div>}
                </div>
              );
            })}
            {entries.length < maxAddresses ? (
              <button type="button" className={s.add} disabled={busy || stale} onClick={() => edit()}>
                <Icon name="plus" size={16} />{canSave ? "Save this address" : "Add address"}
              </button>
            ) : <div className={s.help}>You’ve saved {maxAddresses} addresses. Remove one in your profile to add another.</div>}
          </>
        )}
        {draft && <form ref={editor} className={s.editor} onSubmit={save}>
          <fieldset disabled={busy || stale}>
            <legend>{draft.id ? "Edit address" : "New address"}</legend>
            <div className={s.labels} role="group" aria-label="Address label">
              {addressLabels.map(label => <button key={label} aria-pressed={draft.label === label} type="button"
                onClick={() => setDraft({ ...draft, label })}>{label}</button>)}
            </div>
            <label>Custom name (optional)
              <input value={draft.name} maxLength={30} placeholder="e.g. Family home"
                onChange={event => setDraft({ ...draft, name: event.target.value })} />
            </label>
            <label>Address or delivery pin
              <textarea value={draft.address} placeholder="Building, street and neighborhood" maxLength={180}
                rows={3} required minLength={4} autoComplete="street-address"
                onChange={event => setDraft({ ...draft, address: event.target.value })} />
            </label>
            {entries.length > 0 && !entries.some(entry => entry.id === draft.id && entry.isDefault) ? (
              <label className={s.check}>
                <input type="checkbox" checked={draft.isDefault}
                  onChange={event => setDraft({ ...draft, isDefault: event.target.checked })} /> Make default
              </label>
            ) : <div className={s.help}>This will be your default address.</div>}
            <div className={s.actions}>
              <button type="button" onClick={() => { setDraft(null); setError(""); onEditing?.(false); }}>Cancel</button>
              <button type="submit" className={s.submit} disabled={draft.address.trim().length < 4}>
                {busy ? "Saving…" : checkout ? "Save and use" : "Save address"}
              </button>
            </div>
          </fieldset>
        </form>}
        {error && <div className={s.failure} role="alert">
          {error}
          {(!book || stale) && <button type="button" onClick={refresh}>Reload addresses</button>}
        </div>}
        {notice && <div className={s.help} aria-live="polite">{notice}</div>}
      </div>
    </section>
  );
}
