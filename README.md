# RapidCart

[Open RapidCart](https://rapidcart-ashen.vercel.app/register) · [Sign in](https://rapidcart-ashen.vercel.app/login) · [Try live tracking](TRACKING.md)

RapidCart is a grocery delivery app for shoppers, store admins and delivery partners. Shoppers can follow an order from their cart to their doorstep, see their courier on a live map and chat about the drop-off.

## What each person can do

| Role | Features |
| --- | --- |
| Shopper | Search by product or category, save favourites and addresses, place orders, track deliveries and reorder from history. |
| Store admin | Add groceries and photos, set prices and delivery estimates, update inventory, approve partners and assign orders. |
| Delivery partner | Accept assigned deliveries, share a live location during a trip, chat with the shopper and mark orders delivered. |

## Run locally

Use Node.js 24, npm and a separate development database on MongoDB Atlas or a MongoDB replica set. RapidCart uses transactions for inventory and change streams for tracking on Vercel.

```sh
git clone https://github.com/Bikash543/rapidcart.git
cd rapidcart
npm ci
```

Create `.env.local` beside `package.json`. Enter your development database connection string and a new random session secret. Set a separate private invite code if you want to create an admin account.

```dotenv
MONGODB_URL=
AUTH_SECRET=
AUTH_URL=http://localhost:3000
ADMIN_INVITE_CODE=
```

Generate a session secret with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Keep the result in `.env.local` and leave that file out of Git.

```sh
npm run dev
```

Open [the welcome page](http://localhost:3000/register), create an account and choose a role. To follow one order across roles, use separate browser profiles for the shopper, admin and delivery partner.

## Optional integrations

- **Google sign-in** uses `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET`. Register `http://localhost:3000/api/auth/callback/google` as a redirect URI in the Google OAuth client.
- **Delivery tracking** uses WebSockets and Leaflet. The [tracking guide](TRACKING.md) walks through a delivery and explains how to run the app on Vercel or your own Node.js server.
- **Checkout** supports cash on delivery and optional Stripe Checkout in Nepalese rupees. See the [Stripe setup guide](STRIPE.md).

## Development

The app uses Next.js App Router, TypeScript, Tailwind CSS, Motion, Redux Toolkit, Auth.js and Mongoose.

| Command | Purpose |
| --- | --- |
| `npm test` | Check inventory and order retries using in-memory fixtures. |
| `npm run lint` | Run ESLint. |
| `npm run build` | Build the production app. |
| `npm start` | Serve the production build with the local WebSocket server. |
