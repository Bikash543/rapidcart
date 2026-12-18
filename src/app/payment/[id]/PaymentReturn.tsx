"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { MarketIcon } from "@/components/MarketIcon";
import market from "@/components/Storefront.module.css";
import s from "./PaymentReturn.module.css";

function finishCart(userId: string, id: string, paid: boolean) {
  try {
    const key = "rapidcart:checkout:" + userId;
    const pending = JSON.parse(sessionStorage.getItem(key) || "null");
    if (pending?.orderId !== id) return;
    sessionStorage.removeItem(key);
    if (!paid) return;
    const cartKey = "rapidcart:shop:" + userId;
    const saved = JSON.parse(localStorage.getItem(cartKey) || "{}");
    // Do not erase an updated cart or a different user's cart on a delayed return.
    for (const item of pending.items) {
      if (saved.cart?.[item.id] === item.quantity) delete saved.cart[item.id];
    }
    localStorage.setItem(cartKey, JSON.stringify(saved));
  } catch { /* Never repeat a payment because local storage was blocked. */ }
}

type Props = { userId: string; id: string; total: number; cancel: boolean };

export default function PaymentReturn({ userId, id, total, cancel }: Props) {
  const [attempt, setAttempt] = useState({ cancel });
  const [resume, setResume] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(true);

  useEffect(() => {
    let stopped = false;
    let timer: number;
    async function check(tries = 0) {
      try {
        const response = await fetch("/api/stripe/status", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, cancel: attempt.cancel }), signal: AbortSignal.timeout(25000),
        });
        const result = await response.json();
        if (stopped) return;
        if (!response.ok || result.orderId !== id) throw new Error();
        if (result.expired) {
          finishCart(userId, id, false);
          window.location.replace("/?payment=cancelled" + (result.admin ? "&view=shop" : ""));
          return;
        }
        if (result.url) {
          const url = new URL(result.url);
          if (url.origin !== "https://checkout.stripe.com" || url.username || url.password) throw new Error();
          setResume(url.href);
          setMessage("Finish paying by card or return to your cart.");
        } else if (result.processing) {
          if (tries < 5) {
            timer = window.setTimeout(() => check(tries + 1), 2200);
            return;
          }
          setMessage("Your payment is still processing. Check its status before trying again.");
        } else {
          finishCart(userId, id, true);
          window.location.replace("/order-success/" + id);
          return;
        }
      } catch {
        if (stopped) return;
        setMessage("We couldn’t confirm your payment. Check again before placing another order.");
      }
      setPending(false);
    }
    void check();
    return () => { stopped = true; window.clearTimeout(timer); };
  }, [attempt, id, userId]);

  function retry(cancel: boolean) {
    setPending(true);
    setResume("");
    setAttempt({ cancel });
  }

  return (
    <main className={`${market.store} ${s.page}`}>
      <section className={s.card} aria-live="polite" aria-busy={pending}>
        <span className={s.mark}><MarketIcon name="bag" size={30} /></span>
        <h1>{pending ? "Checking payment…" : resume ? "Payment open" : "Check payment"}</h1>
        <strong>NPR {total.toLocaleString("en-IN")}</strong>
        <p>{pending ? "Please wait while we check with Stripe." : message}</p>
        {!pending && (resume ? <>
          <a className={market.primary} href={resume}>Continue to Stripe</a>
          <button className={s.link} onClick={() => retry(true)}>Cancel payment and return to cart</button>
        </> : <>
          <button className={market.primary} onClick={() => retry(false)}>Check again</button>
          <Link className={s.link} href="/">Return to store</Link>
        </>)}
      </section>
    </main>
  );
}
