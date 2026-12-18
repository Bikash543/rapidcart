import { upgradeWebSocket } from "@vercel/functions";
import { auth } from "@/auth";
import { serveTracking } from "@/lib/trackingServer";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function GET(request: Request) {
  if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") {
    return new Response(null, { status: 426 });
  }
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) return new Response(null, { status: 403 });
  const session = await auth();
  const id = session?.user?.id;
  if (!id) return new Response(null, { status: 401 });
  return upgradeWebSocket(socket => serveTracking(socket, id), { maxPayload: 1024 });
}
