# Live delivery map

Start RapidCart with `npm run dev`. If a development server was already running when you added tracking, restart it once. Use `npm run build` followed by `npm start` for production. For self-hosted installations, both scripts run Next.js and the WebSocket endpoint on the same port through `server.mjs`. Running the Next.js CLI directly skips the socket server.

## Try a delivery

1. Place an order as a customer. For a second pin and straight-line distance, confirm a GPS drop-off at checkout. A typed address still works and shows the courier pin.
2. As admin, move that order to Packing and assign an approved delivery partner.
3. In a separate signed-in browser, the assigned partner chooses **Accept delivery**, **Start delivery**, then **Share live location**. Allow location access and keep this page open in the foreground.
4. As the customer, select **Track delivery** on the home page. With multiple deliveries, find the order in **Ongoing orders**. The green bike shows the partner. Drag the map to explore it and press **Recenter map** to follow the courier again.
5. Try **Stop sharing**, then share again. The customer should see the pin disappear and return. Completing or cancelling the delivery closes tracking for that order.

For testing on one computer, use separate browser profiles and Chrome DevTools → More tools → Sensors to simulate movement in the courier's tab. For testing on a phone, use a trusted HTTPS address. A plain HTTP address on your local network generally cannot request GPS. See [browser geolocation requirements](https://developer.mozilla.org/en-US/docs/Web/API/Geolocation/watchPosition).

## How it works

- The browser opens a WebSocket at `/live-delivery` locally or `/api/store/live` on Vercel and requests one order. The server verifies the browser origin and checks the signed session against the current order using `/api/store/tracking`. Only the owner and store admins may watch. Only the assigned, approved partner on an accepted, out-for-delivery order may publish.
- The courier sends movement updates at most once every two seconds. When stationary, the app requests a fresh reading after ten seconds. The server uses the existing store API to validate coordinates, check the assignment again and timestamp the fix. MongoDB only holds the latest fix. Stopping or ending delivery clears it.
- Each successful update signals the order's subscribers through a Node channel locally or a MongoDB change stream on Vercel. The server checks each viewer's access again and sends the saved point or a clear event. A revision number prevents late store snapshots from rolling back the map.
- Sockets reconnect automatically. The existing authenticated HTTP upload and store refresh cover outages. After 35 seconds a fix is marked delayed. After 90 seconds the app hides it even if the partner went offline without sending a stop request.
- Leaflet loads visible map tiles from [OpenStreetMap](https://operations.osmfoundation.org/policies/tiles/). Tile requests reveal the viewed map area to the tile provider. If tiles are unavailable, the markers still work. **Hide streets** switches to a plain background.

## Vercel

Choose the Next.js preset with Node 24. Vercel builds automatically set `VERCEL=1`, which selects the [Vercel WebSocket route](https://vercel.com/docs/functions/websockets). It uses MongoDB change streams so viewers and couriers can connect to different instances. The Atlas database user needs change stream access on the orders collection. Sockets reconnect at the function duration limit and resume from the last saved fix. HTTP updates and the store refresh remain available if WebSockets or change streams are unavailable.

Use a production-only AUTH_SECRET, MONGODB_URL, ADMIN_INVITE_CODE and the canonical HTTPS AUTH_URL. Configure AUTH_GOOGLE_ID and AUTH_GOOGLE_SECRET with the same Google OAuth client and add the production /api/auth/callback/google redirect URI to that client. Keep localhost settings in .env.local. See STRIPE.md before enabling card payments. Keep secrets out of source control and out of NEXT_PUBLIC_ variables.

## Self-hosted Node

Run one long-lived Node process for this version. The same server handles the app and sockets and needs access to its own local port. A reverse proxy must forward WebSocket upgrades on `/live-delivery`, preserve the public Host header, and set `X-Forwarded-Proto` to `https` when it terminates TLS. The browser then uses WSS. No separate socket service or new secret is needed.
