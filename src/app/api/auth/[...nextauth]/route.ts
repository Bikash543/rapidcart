import { googleSignupProof, handlers } from "@/auth";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";

const callbackPath = "/api/auth/callback/google";

async function setSignupCookie(request: NextRequest, proof: string) {
  const jar = await cookies();
  jar.set("rapidcart-google-signup", proof, {
    httpOnly: true,
    sameSite: "lax",
    secure: request.nextUrl.protocol === "https:",
    path: callbackPath,
    maxAge: proof ? 15 * 60 : 0,
  });
}

export async function POST(request: NextRequest) {
  if (request.nextUrl.pathname !== "/api/auth/signin/google") {
    return handlers.POST(request);
  }

  // Auth.js needs the original request to verify CSRF and start Google OAuth.
  const form = request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded")
    ? await request.clone().formData()
    : null;
  const response = await handlers.POST(request);
  const location = response.headers.get("location");
  const state = location && new URL(location, request.url).searchParams.get("state");
  const signup = form?.get("intent") === "signup";
  await setSignupCookie(request, signup && state ? googleSignupProof(state) : "");
  return response;
}

export async function GET(request: NextRequest) {
  const response = await handlers.GET(request);
  if (request.nextUrl.pathname === callbackPath) {
    await setSignupCookie(request, "");
  }
  return response;
}
