import { createHmac } from "node:crypto";
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import bcrypt from "bcryptjs";
import { mongo } from "mongoose";
import connectDb from "./lib/db";
import { signupEmailIssue } from "./lib/signupEmail";
import User from "./models/user.model";

const googleClientId = process.env.AUTH_GOOGLE_ID?.trim();
const googleClientSecret = process.env.AUTH_GOOGLE_SECRET?.trim();

// Tie an explicit signup to one Google redirect. Auth.js also validates state and PKCE.
export function googleSignupProof(state: string) {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is missing");
  return createHmac("sha256", secret).update("google-signup:" + state).digest("hex");
}

async function getGoogleUser(googleId: string, email: string, name: string, signup: boolean) {
  await connectDb();

  // Only the stable Google account ID can identify a returning user.
  const existing = await User.findOne({ googleId });
  if (signup && existing) return "/login?error=GoogleAccountExists";
  if (existing?.email === email) return existing;

  // Never link an existing password account based on email alone.
  const owner = await User.exists({ email }).collation({ locale: "en", strength: 2 });
  if (owner) return "/login?error=OAuthAccountNotLinked";

  try {
    if (existing) {
      existing.email = email;
      return await existing.save();
    }

    // Only an explicit signup can create a new account.
    if (!signup) return "/login?error=GoogleAccountNotFound";
    const issue = await signupEmailIssue(email);
    if (issue) return issue.status === 503 ? "/login?error=EmailCheckUnavailable" : "/login?error=SignupEmail";
    return await User.create({ googleId, email, name });
  } catch (error) {
    // Two simultaneous signups can race after the lookup.
    if (error instanceof mongo.MongoServerError && error.code === 11000) {
      return "/login?error=OAuthAccountNotLinked";
    }
    throw error;
  }
}

export const { handlers, signIn, signOut, auth, unstable_update: updateSession } = NextAuth((request) => ({
  providers: [
    ...(googleClientId && googleClientSecret
      ? [Google({
          clientId: googleClientId,
          clientSecret: googleClientSecret,
          checks: ["pkce", "state"],
        })]
      : []),
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize({ email, password }) {
        if (typeof email !== "string" || !email.trim() ||
            typeof password !== "string" || !password || bcrypt.truncates(password)) {
          return null;
        }
        await connectDb();
        const user = await User.findOne({ email: email.trim() }).select("+password").collation({
          locale: "en",
          strength: 2,
        });
        if (!user?.password || !(await bcrypt.compare(password, user.password))) {
          return null;
        }

        return {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          role: user.role,
        };
      },
    }),
  ],
  callbacks: {
    // The homepage proxy calls this before Next.js renders the page.
    authorized({ auth, request }) {
      if (!auth?.user?.id) {
        return Response.redirect(new URL("/login", request.url), 307);
      }
      return true;
    },
    async signIn({ account, profile, user }) {
      if (account?.provider !== "google") return true;
      if (profile?.email_verified !== true || !profile.email?.trim() ||
          !profile.sub || profile.sub !== account.providerAccountId) {
        return false;
      }

      const state = request?.nextUrl.searchParams.get("state");
      const proof = request?.cookies.get("rapidcart-google-signup")?.value;
      const signup = !!state && proof === googleSignupProof(state);
      const email = profile.email.trim().toLowerCase();
      const dbUser = await getGoogleUser(
        profile.sub,
        email,
        profile.name?.trim() || email.split("@")[0],
        signup,
      );
      if (typeof dbUser === "string") return dbUser;

      // Use the RapidCart identity and role for both login methods.
      user.id = dbUser._id.toString();
      user.name = dbUser.name;
      user.email = dbUser.email;
      user.role = dbUser.role;
      return true;
    },
    async jwt({ token, user, trigger }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
      } else if (trigger === "update") {
        // Always take the saved role from MongoDB, even for client-initiated updates.
        if (typeof token.id !== "string") return null;
        await connectDb();
        const account = await User.findById(token.id).select("role").lean();
        if (!account) return null;
        token.role = account.role;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as string;
      }
      return session;
    },
  },
  pages: { signIn: "/login", error: "/login" },
  session: { strategy: "jwt", maxAge: 10 * 24 * 60 * 60 },
  secret: process.env.AUTH_SECRET,
}));
