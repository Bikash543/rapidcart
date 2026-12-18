import "server-only";

// Never use the incoming Host header to decide where Stripe sends a customer.
export function stripeSettings() {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  const webhook = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  const url = process.env.STRIPE_APP_URL || process.env.AUTH_URL || process.env.NEXTAUTH_URL;
  const live = process.env.STRIPE_LIVE_MODE === "true";
  if (!url || !webhook?.startsWith("whsec_") || !key?.startsWith(live ? "sk_live_" : "sk_test_")) return null;
  try {
    const site = new URL(url);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(site.hostname);
    if (site.username || site.password || site.search || site.hash || site.pathname !== "/") return null;
    if (site.protocol !== "https:" && (site.protocol !== "http:" || live || !local)) return null;
    return { key, webhook, origin: site.origin, live };
  } catch { return null; }
}
