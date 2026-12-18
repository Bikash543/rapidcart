// Auth.js verifies the session and runs the authorized callback in auth.ts.
export { auth as proxy } from "@/auth";

// Login, signup and Auth.js routes stay public.
export const config = {
  matcher: "/",
};
