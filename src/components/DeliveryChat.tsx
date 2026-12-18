"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import type { ChatMessage, GroceryOrder } from "@/lib/catalog";
import { MarketIcon as Icon } from "./MarketIcon";
import s from "./DeliveryChat.module.css";

type ChatProps = { order: GroceryOrder; courier?: boolean };
type Request = { text: string; requestId: string } | { readThrough: string };
const endpoint = "/api/store/chat";
const time = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" });

async function requestChat(id: string, session: string, signal: AbortSignal, body?: Request) {
  const query = new URLSearchParams({ id, session });
  const response = await fetch(body ? endpoint : endpoint + "?" + query, {
    cache: "no-store",
    signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
    ...(body && {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, session, ...body }),
    }),
  });
  if ([401, 403, 404].includes(response.status)) return null;
  const result = await response.json();
  if (!response.ok || !Array.isArray(result.messages)) throw new Error(result.message || "Please try again.");
  return result.messages as ChatMessage[];
}

export default function DeliveryChat({ order, courier }: ChatProps) {
  if (!order.chatSession || !order.accepted || (order.status !== "Packing" && order.status !== "Out for delivery")) return null;
  // A new assignment gets a separate conversation, including its draft and read state.
  return <Conversation key={order.chatSession} session={order.chatSession} id={order.id}
    unread={order.chatUnread ?? 0} title={courier ? "Chat with customer" : "Chat with delivery partner"}
    recipient={courier ? order.customer : order.partnerName} />;
}

function Conversation({ id, session, unread, title, recipient }: {
  id: string; session: string; unread: number; title: string; recipient?: string;
}) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [closed, setClosed] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [offline, setOffline] = useState(false);
  const [atBottom, setAtBottom] = useState(true);
  const [visible, setVisible] = useState(false);
  const log = useRef<HTMLDivElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const upload = useRef<AbortController | null>(null);
  const retry = useRef<{ text: string; requestId: string } | null>(null);
  const read = useRef("");
  const latest = messages?.at(-1);
  const lastReceived = messages?.findLast(message => !message.mine)?.id;

  useEffect(() => () => upload.current?.abort(), []);

  // Only poll an expanded conversation on the visible page.
  useEffect(() => {
    if (!open || closed || sending) return;
    const controller = new AbortController();
    let pending = false;
    async function refresh() {
      if (document.hidden || pending || upload.current) return;
      pending = true;
      try {
        const next = await requestChat(id, session, controller.signal);
        if (controller.signal.aborted || upload.current) return;
        if (!next) { setClosed(true); return; }
        setOffline(false);
        setMessages(current => current && current.at(-1)?.id === next.at(-1)?.id ? current : next);
      } catch {
        if (!controller.signal.aborted && !upload.current) setOffline(true);
      } finally {
        pending = false;
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 2500);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [open, closed, sending, id, session]);

  useEffect(() => {
    const node = end.current;
    if (!open || !node || closed) return;
    // Wait for the most recent message to be on screen before acknowledging it.
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(node);
    return () => observer.disconnect();
  }, [open, closed]);

  useEffect(() => {
    const node = log.current;
    if (open && node && atBottom) node.scrollTop = node.scrollHeight;
  }, [open, atBottom, latest?.id]);

  useEffect(() => {
    if (!open || closed || !visible || !atBottom || !lastReceived || !latest) return;
    const controller = new AbortController();
    let pending = false;
    async function acknowledge() {
      if (pending || document.hidden || !lastReceived || !latest || read.current === lastReceived) return;
      pending = true;
      try {
        const result = await requestChat(id, session, controller.signal, { readThrough: latest.id });
        if (controller.signal.aborted) return;
        if (!result) { setClosed(true); return; }
        read.current = lastReceived;
        window.dispatchEvent(new Event("rapidcart:chat-read"));
      } catch { /* Retry on the next interval while the conversation is visible. */ }
      finally { pending = false; }
    }
    void acknowledge();
    const timer = window.setInterval(acknowledge, 5000);
    document.addEventListener("visibilitychange", acknowledge);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", acknowledge);
    };
  }, [open, closed, visible, atBottom, lastReceived, latest, id, session]);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || upload.current || closed || !open) return;
    if (retry.current?.text !== text) {
      const requestId = crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(18)),
        value => value.toString(16).padStart(2, "0")).join("");
      retry.current = { text, requestId };
    }
    const controller = new AbortController();
    upload.current = controller;
    setSending(true);
    setError("");
    input.current?.focus({ preventScroll: true });
    try {
      const next = await requestChat(id, session, controller.signal, retry.current);
      if (!next) { setClosed(true); return; }
      retry.current = null;
      setAtBottom(true);
      setMessages(next);
      setOffline(false);
      setDraft("");
    } catch (cause) {
      setError(cause instanceof Error && cause.name === "Error" ? cause.message : "Couldn’t send. Try again.");
    } finally {
      upload.current = null;
      setSending(false);
    }
  }

  return (
    <section className={s.chat} aria-label="Delivery chat">
      <button type="button" className={s.toggle} ref={toggle} aria-label={title}
        aria-describedby={unread && !closed && (!open || !atBottom) ? panelId + "-unread" : undefined}
        aria-controls={panelId} aria-expanded={open}
        onClick={() => {
          setOpen(!open);
          setAtBottom(true);
          setVisible(false);
          if (!open) requestAnimationFrame(() => {
            input.current?.focus({ preventScroll: true });
            input.current?.scrollIntoView({ block: "nearest" });
          });
        }}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
          strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 16a8 8 0 0 1-2-5.5C3 6 7 3 12 3s9 3 9 7.5-4 8-9 8c-1 0-2-.1-3-.4L3.5 21 5 16Z"/>
          <path d="M9 10.7h.1m3.3 0h.1m3.3 0h.1"/>
        </svg>
        <span>{title}</span>
        {unread > 0 && !closed && (!open || !atBottom) && <b id={panelId + "-unread"}>{unread}<span className={s.sr}> unread messages</span></b>}
        <Icon name="down" size={16} />
      </button>
      <div id={panelId} hidden={!open} className={s.panel} onKeyDown={event => {
        if (event.key === "Escape" && !event.nativeEvent.isComposing) {
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
          setVisible(false);
          toggle.current?.focus();
        }
      }}>
        {closed ? <div className={s.note}>This conversation is closed.</div> : <>
          <div className={s.log} role="log" aria-label="Delivery messages" aria-relevant="additions" ref={log} tabIndex={0}
            onScroll={event => {
              const node = event.currentTarget;
              setAtBottom(node.scrollHeight - node.scrollTop - node.clientHeight < 28);
            }}>
            {!messages && !offline && <div className={s.note}>Loading messages…</div>}
            {messages?.length === 0 && <div className={s.note}>{recipient ? "Send a delivery update to " + recipient + "." : "Share a delivery update here."}</div>}
            {messages?.map(message => (
              <div key={message.id} className={s.bubble} data-mine={message.mine}>
                <span className={s.sr}>{message.mine ? "You" : recipient} </span><span>{message.text}</span>
                <time dateTime={new Date(message.sentAt).toISOString()}>{time.format(message.sentAt)}</time>
              </div>
            ))}
            <div ref={end} aria-hidden="true" className={s.end} />
          </div>
          {!atBottom && <button type="button" className={s.latest} onClick={() => setAtBottom(true)}>
            Latest messages <Icon name="down" size={14} />
          </button>}
          {(error || offline) && <div className={s.alert} role="alert">{error || "Reconnecting to chat…"}</div>}
          <form className={s.form} onSubmit={send}>
            <textarea ref={input} rows={2} value={draft} maxLength={500} readOnly={sending}
              aria-label="Delivery message" placeholder="Write a message…" onChange={event => {
                setDraft(event.target.value);
                setError("");
              }} onKeyDown={event => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }} />
            <button type="submit" disabled={sending || !draft.trim()} aria-label="Send message">
              <Icon name="arrow" size={19} />
            </button>
          </form>
          <div className={s.hint} aria-live="polite">
            {sending ? "Sending…" : draft.length >= 450 ? draft.length + " / 500" : "Chat closes when the delivery ends."}
          </div>
        </>}
      </div>
    </section>
  );
}
