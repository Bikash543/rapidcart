"use client";

import Image from "next/image";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { Suspense, useState, type FormEvent } from "react";
import { redirect, useSearchParams } from "next/navigation";
import { FormIcon, GoogleAuthButton } from "@/components/RegisterForm";
import { SessionProvider, signIn, useSession } from "next-auth/react";

const focus = "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#54735B]";
const field = "w-full rounded-[14px] border border-[#DFE3D9] bg-[#F8F9F5] py-3.5 pl-12 pr-4 text-base text-[#203D30] outline-none transition placeholder:text-[#838D80] hover:border-[#C1CCB7] focus:border-[#718462] focus:bg-white focus:ring-4 focus:ring-[#718462]/10 sm:text-sm";
const primary = `flex w-full items-center justify-center gap-3 rounded-full bg-[#203D30] px-6 py-4 text-sm font-medium text-white shadow-[0_8px_20px_-10px_rgba(32,61,48,0.4)] transition-colors hover:bg-[#2D5340] ${focus}`;

function LoginError() {
  const error = useSearchParams().get("error");
  if (!error) return null;

  if (error === "SignupEmail" || error === "EmailCheckUnavailable") {
    return (
      <p role="alert" className="mt-4 text-sm text-[#963E29]">
        {error === "EmailCheckUnavailable"
          ? "We couldn’t check your email domain. Please try again shortly."
          : "Use a regular email address with a working mail domain to create your account."}
      </p>
    );
  }

  if (error === "GoogleAccountNotFound") {
    return (
      <p role="alert" className="mt-4 text-sm text-[#963E29]">
        No RapidCart account is linked to this Google account.{" "}
        <Link href="/register?step=2" className="font-semibold underline underline-offset-4">
          Sign up with Google first
        </Link>.
      </p>
    );
  }

  if (error === "GoogleAccountExists") {
    return (
      <p role="status" className="mt-4 text-sm text-[#285F3C]">
        You already have a RapidCart account. Select Sign in with Google below.
      </p>
    );
  }

  const text = error === "OAuthAccountNotLinked"
    ? "This email already has an account. Use your original sign-in method."
    : "Sign-in could not be completed. Please try again or use email.";

  return <p role="alert" className="mt-4 text-center text-sm text-[#963E29]">{text}</p>;
}

function LoginPanel() {
  const { data: session, status } = useSession();
  const reduceMotion = useReducedMotion();
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [showLoginError, setShowLoginError] = useState(true);
  const [signedIn, setSignedIn] = useState(false);
  if (signedIn || session?.user?.id) redirect("/");

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || status === "loading") return;

    const values = new FormData(event.currentTarget);
    const email = String(values.get("email") ?? "").trim();
    const password = String(values.get("password") ?? "");

    setLoading(true);
    setShowLoginError(false);
    setMessage("");
    try {
      const result = await signIn("credentials", {
        email, password, redirect: false, redirectTo: "/",
      });
      if (result?.error === "CredentialsSignin") {
        setMessage("Invalid email or password");
      } else if (!result?.ok || result.error) {
        setMessage("Unable to sign in. Please try again.");
      } else {
        setSignedIn(true);
      }
    } catch {
      setMessage("Unable to connect. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <motion.section
      initial={reduceMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: "easeOut" }}
      className="mx-auto w-full max-w-[460px]"
      aria-labelledby="login-heading"
    >
      <Link
        href="/register"
        className={`mb-7 inline-flex items-center gap-2 rounded-sm text-xs font-medium text-[#63735E] transition hover:text-[#203D30] ${focus}`}
      >
        <FormIcon kind="arrow" className="h-4 w-4 rotate-180" />
        Back to welcome
      </Link>

      <div className="rounded-[28px] border border-[#E2E6DB] bg-[#FFFEFB] p-6 shadow-[0_20px_70px_-35px_rgba(32,61,48,0.18)] sm:p-9">
        <p className="mb-4 text-[10px] font-semibold tracking-[0.2em] text-[#65764F]">
          ACCOUNT SIGN IN
        </p>
        <h1
          id="login-heading"
          className="text-[34px] leading-tight font-medium tracking-[-0.055em] sm:text-[40px]"
        >
          Welcome back<span className="text-[#8B996E]">.</span>
        </h1>
        <p className="mt-3 text-[13px] leading-6 text-[#63735E]">
          Sign in to your RapidCart account.
        </p>

        {showLoginError && (
          <Suspense fallback={null}>
            <LoginError />
          </Suspense>
        )}
        <GoogleAuthButton intent="login" disabled={loading || status === "loading"} />

        <form
          method="post"
          onSubmit={handleLogin}
          onInput={() => {
            setShowLoginError(false);
            setMessage("");
          }}
        >
          <fieldset className="space-y-5">
            <legend className="sr-only">Sign-in details</legend>
            <div>
              <label
                htmlFor="login-email"
                className="mb-2 block text-xs font-medium"
              >
                Email address
              </label>
              <div className="relative">
                <FormIcon
                  kind="mail"
                  className="pointer-events-none absolute left-4 top-4 h-[18px] w-[18px] text-[#7D8F71]"
                />
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  placeholder="you@example.com"
                  className={field}
                />
              </div>
            </div>
            <div>
              <label
                htmlFor="login-password"
                className="mb-2 block text-xs font-medium"
              >
                Password
              </label>
              <div className="relative">
                <FormIcon
                  kind="lock"
                  className="pointer-events-none absolute left-4 top-4 h-[18px] w-[18px] text-[#7D8F71]"
                />
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  placeholder="Enter your password"
                  className={`${field} pr-14`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  aria-controls="login-password"
                  className={`absolute right-2 top-1.5 flex h-10 w-10 items-center justify-center rounded-lg text-[#687C5E] transition hover:bg-[#E9EEDF] hover:text-[#203D30] ${focus}`}
                >
                  <FormIcon
                    kind={showPassword ? "eyeOff" : "eye"}
                    className="h-[18px] w-[18px]"
                  />
                </button>
              </div>
            </div>
          </fieldset>

          <motion.button
            type="submit"
            disabled={loading || status === "loading"}
            aria-busy={loading}
            whileHover={reduceMotion || loading ? undefined : { y: -2 }}
            whileTap={reduceMotion || loading ? undefined : { scale: 0.985 }}
            className={`mt-7 ${primary} disabled:cursor-wait disabled:opacity-70`}
          >
            {loading ? (
              <>
                <span
                  aria-hidden="true"
                  className="h-4 w-4 rounded-full border-2 border-white/40 border-t-white motion-safe:animate-spin"
                />
                Signing in...
              </>
            ) : (
              <>
                Sign in
                <FormIcon kind="arrow" className="h-4 w-4" />
              </>
            )}
          </motion.button>
          {message && (
            <p role="status" className="mt-4 text-center text-sm">
              {message}
            </p>
          )}
        </form>

        <p className="mt-6 text-center text-xs leading-6 text-[#63735E]">
          New to RapidCart?{" "}
          <Link
            href="/register?step=2"
            className={`rounded-sm font-semibold text-[#203D30] underline decoration-[#A8B69A] underline-offset-4 transition hover:text-[#668151] ${focus}`}
          >
            Create an account
          </Link>
        </p>
      </div>
    </motion.section>
  );
}

export default function Login() {
  return (
    <div className="min-h-svh bg-[#F7F6F2] font-sans text-[#203D30] antialiased selection:bg-[#DCE5CA] [&_button:enabled]:cursor-pointer">
      <div className="mx-auto max-w-[1280px] px-5 sm:px-10 lg:px-14">
        <header className="flex items-center justify-between border-b border-[#203D30]/10 py-6">
          <Link href="/register" aria-label="RapidCart welcome" className={`flex items-center gap-2.5 rounded-sm ${focus}`}>
            <span className="flex h-10 w-10 items-center justify-center rounded-[13px] bg-[#203D30] text-[#E1E9CB]">
              <FormIcon kind="bag" className="h-[22px] w-[22px]" />
            </span>
            <span className="text-[23px] font-semibold tracking-[-1.1px]">rapidcart<span className="text-[#8B996E]">.</span></span>
          </Link>
          <Link href="/register?step=2" className={`rounded-full border border-[#203D30]/20 px-4 py-2.5 text-xs font-medium transition hover:border-[#203D30] hover:bg-white sm:px-5 ${focus}`}>
            Sign up
          </Link>
        </header>

        <main className="grid items-center gap-10 py-8 sm:py-12 lg:min-h-[calc(100svh-90px)] lg:grid-cols-[0.95fr_1fr] lg:gap-20 lg:py-10">
          <aside className="relative hidden min-h-[560px] overflow-hidden rounded-[28px] bg-[#203D30] shadow-[0_20px_60px_-40px_rgba(32,61,48,0.5)] lg:block xl:min-h-[620px]">
            <Image
              src="https://images.unsplash.com/photo-1543168256-418811576931?auto=format&fit=crop&w=1100&q=85"
              alt="Fresh groceries and pantry staples"
              fill
              sizes="(min-width: 1024px) 520px, 0px"
              unoptimized
              className="object-cover"
            />
            <div className="absolute inset-0 bg-linear-to-t from-[#102A1D] via-[#183B28]/30 to-black/5" />
            <div className="absolute inset-x-9 bottom-10 text-white">
              <span className="mb-5 block h-px w-10 bg-[#DCE6C7]/70" />
              <p className="text-[48px] leading-[1.08] font-medium tracking-[-0.055em]">
                Good food.<br />
                <span className="font-serif font-normal italic text-[#DCE6C7]">Better days.</span>
              </p>
              <p className="mt-5 text-sm leading-7 text-white/85">Your favourites, delivered.</p>
            </div>
          </aside>
          <SessionProvider>
            <LoginPanel />
          </SessionProvider>
        </main>
      </div>
    </div>
  );
}
