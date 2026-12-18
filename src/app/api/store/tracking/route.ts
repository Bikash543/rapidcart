import { getShopper, StoreError } from "@/lib/store";
import { readTracking } from "@/lib/tracking";

const headers = { "Cache-Control": "private, no-store" };

// The self-hosted socket server forwards the connecting browser's signed cookie.
export async function GET(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get("id") ?? "";
    return Response.json(await readTracking(await getShopper(), id), { headers });
  } catch (error) {
    return new Response(null, { status: error instanceof StoreError ? error.status : 503, headers });
  }
}
