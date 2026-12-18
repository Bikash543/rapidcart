# Stripe card payments in RapidCart

RapidCart uses Stripe-hosted Checkout for card payments in Nepalese rupees (NPR). Cash on delivery stays available by default. The browser never handles raw card details. No publishable key is needed for this redirect flow.

## Run a test checkout locally

1. Use a Stripe sandbox with cards enabled and a separate test database. Test orders reserve stock and appear in the store like cash orders. Tracked inventory requires MongoDB Atlas or a replica set.
2. Install the [Stripe CLI](https://docs.stripe.com/stripe-cli) and run these commands from a terminal. Keep the listener running.

   ```powershell
   stripe login
   stripe listen --forward-to http://localhost:3000/api/stripe/webhook
   ```

3. Add the settings below to `.env.local` in the RapidCart folder beside `package.json`. Keep your existing database and Auth.js settings. Fill the first line with your [sandbox secret key](https://dashboard.stripe.com/test/apikeys) and the second with the signing secret printed by the listener. Keep both private. Never use a `NEXT_PUBLIC_` prefix for either one.

   ```dotenv
   STRIPE_SECRET_KEY=
   STRIPE_WEBHOOK_SECRET=
   STRIPE_APP_URL=http://localhost:3000
   STRIPE_LIVE_MODE=false
   ```

4. Restart `npm run dev` and open the same address as `STRIPE_APP_URL`. For another port, change the URL in both the listener and the settings. The app disables card checkout when the required settings are missing.
5. Sign in as a shopper. Add groceries, choose **Review order**, enter your address, and select **Card via Stripe**. Look for **Test mode**. Use [Stripe’s test Visa](https://docs.stripe.com/testing) `4242 4242 4242 4242` with any future expiry and three-digit CVC. Never use a real card for a test.
6. Confirm that the receipt shows **Paid with Stripe**, the amount matches checkout, and the order appears once. Refresh the receipt. Cancel the order while it is still **Placed** and check the refund in the sandbox. On another order, return without paying. Your cart should still contain the groceries.

## How the payment works

- The server calculates the total from the catalog. NPR 600 becomes 60000 paisa. It reserves tracked stock for a single checkout per shopper. Stripe sessions expire after about 31 minutes.
- Only Stripe-confirmed, paid orders enter the delivery queue. The return page and signed webhook both check the session ID, order, amount, currency and payment status. They can run at the same time without placing a second order.
- **Review payment** in the cart lets a shopper resume or cancel an unfinished checkout. Confirmed expiry returns stock. A cancelled paid order requests one full refund to the original payment method. The app retries pending updates during store refreshes. Check unresolved or failed refunds in the Stripe Dashboard.
- If you change Stripe accounts or modes, resolve pending payments first and keep sandbox data separate from production.

## Deploying

Confirm [Stripe account availability](https://stripe.com/global) and [NPR support for your account](https://docs.stripe.com/currencies). Stripe's ability to accept a currency does not determine where a business can open an account.

Register the public HTTPS endpoint `/api/stripe/webhook` for [snapshot events](https://docs.stripe.com/webhooks). Subscribe to `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.expired`, `refund.created`, `refund.updated` and `refund.failed`. Set `STRIPE_APP_URL` to the HTTPS site origin. Use the endpoint's own signing secret on the server. The CLI signing secret only applies to local forwarding.

Keep test mode until you have confirmed checkout, webhook delivery, stock restoration and refunds in a sandbox. Live mode requires a live secret key, the live webhook signing secret, an HTTPS origin and an explicit `STRIPE_LIVE_MODE=true`. Monitor event deliveries and refund failures in Stripe.
