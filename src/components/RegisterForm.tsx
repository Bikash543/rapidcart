"use client";

import Image from "next/image";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { useState, type FormEvent, type ReactNode } from "react";
import axios from "axios";
import { getProviders, signIn } from "next-auth/react";

type RegisterFormProps = {
  onBack: () => void;
};

export function FormIcon({
  kind,
  className = "h-5 w-5",
}: {
  kind: "bag" | "arrow" | "user" | "mail" | "lock" | "eye" | "eyeOff" | "check";
  className?: string;
}) {
  const paths: Record<typeof kind, ReactNode> = {
    bag: <><path d="M5 7h14l1 14H4L5 7Z" /><path d="M8 8V6a4 4 0 0 1 8 0v2" /></>,
    arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
    user: <><circle cx="12" cy="8" r="4" /><path d="M5 21v-2a7 7 0 0 1 14 0v2" /></>,
    mail: <><rect x="3" y="5" width="18" height="14" rx="3" /><path d="m4 7 8 6 8-6" /></>,
    lock: <><rect x="5" y="10" width="14" height="11" rx="3" /><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" /></>,
    eye: <><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></>,
    eyeOff: <><path d="m3 3 18 18M10.6 5.1 12 5c6 0 10 7 10 7a22 22 0 0 1-3 3.8M6.2 6.2A23 23 0 0 0 2 12s4 7 10 7a11 11 0 0 0 5.8-1.8M10 10a3 3 0 0 0 4 4" /></>,
    check: <path d="m5 12 4 4L19 6" />,
  };
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className}>
      {paths[kind]}
    </svg>
  );
}

export function GoogleAuthButton({
  intent,
  disabled,
}: {
  intent: "signup" | "login";
  disabled: boolean;
}) {
  const reduceMotion = useReducedMotion();
  const label = intent === "signup" ? "Sign up with Google" : "Sign in with Google";
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function handleGoogle() {
    if (pending || disabled) return;
    setPending(true);
    setError("");
    try {
      const providers = await getProviders();
      if (!providers?.google) {
        setError("Google sign-in is unavailable right now. You can still use email.");
        return;
      }
      await signIn("google", { intent, redirectTo: "/" });
    } catch {
      setError("Could not connect to Google. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <motion.button
        type="button"
        onClick={handleGoogle}
        disabled={disabled || pending}
        aria-busy={pending}
        whileHover={reduceMotion || pending || disabled ? undefined : { y: -1 }}
        whileTap={reduceMotion || pending || disabled ? undefined : { scale: 0.985 }}
        className="mt-6 flex w-full items-center justify-center gap-3 rounded-full border border-[#DDE2D5] bg-white px-5 py-3.5 text-[13px] font-medium text-[#344B3D] transition-colors hover:border-[#A5B497] hover:bg-[#F8FAF4] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#54735B] disabled:cursor-wait disabled:opacity-60"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0">
          <path fill="#4285F4" d="M21.6 12.23c0-.71-.06-1.39-.18-2.05H12v3.88h5.38a4.6 4.6 0 0 1-2 3.02v2.51h3.24c1.9-1.75 2.98-4.33 2.98-7.36Z" />
          <path fill="#34A853" d="M12 22c2.7 0 4.96-.9 6.62-2.41l-3.24-2.51c-.9.6-2.04.96-3.38.96-2.6 0-4.81-1.76-5.6-4.12H3.05v2.59A10 10 0 0 0 12 22Z" />
          <path fill="#FBBC05" d="M6.4 13.92a6 6 0 0 1 0-3.84V7.49H3.05a10 10 0 0 0 0 9.02l3.35-2.59Z" />
          <path fill="#EA4335" d="M12 5.96c1.47 0 2.79.51 3.83 1.51l2.87-2.88A9.64 9.64 0 0 0 12 2a10 10 0 0 0-8.95 5.49l3.35 2.59C7.19 7.72 9.4 5.96 12 5.96Z" />
        </svg>
        {pending ? "Connecting to Google..." : label}
      </motion.button>
      {error && <p role="alert" className="mt-3 text-center text-sm text-[#963E29]">{error}</p>}
      <div className="my-5 flex items-center gap-4">
        <span aria-hidden="true" className="h-px flex-1 bg-[#E5E8DE]" />
        <span className="text-[11px] text-[#78816E]">or continue with email</span>
        <span aria-hidden="true" className="h-px flex-1 bg-[#E5E8DE]" />
      </div>
    </>
  );
}

export default function RegisterForm({ onBack }: RegisterFormProps) {
  const reduceMotion = useReducedMotion();
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error" | "email";
    message: string;
  } | null>(null);

  const handleRegister = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loading) return;

    const form = event.currentTarget;
    const values = new FormData(form);
    const name = String(values.get("name") ?? "").trim();
    const email = String(values.get("email") ?? "").trim();
    const password = String(values.get("password") ?? "");

    setFeedback(null);
    setLoading(true);
    try {
      const result = await axios.post<{ message: string }>("/api/auth/register", {
        name,
        email,
        password,
      });
      form.reset();
      setShowPassword(false);
      setFeedback({ type: "success", message: result.data.message });
    } catch (error) {
      let message = "Unable to create your account right now. Please try again later.";
      if (axios.isAxiosError<{ message?: string; field?: string }>(error)) {
        const response = error.response;
        if (!response) {
          message = "Unable to connect. Check your connection and try again.";
        } else if ([400, 409, 503].includes(response.status)) {
          message = response.data?.message || message;
          if (response.data?.field === "email") {
            setFeedback({ type: "email", message });
            return;
          }
        }
      }
      setFeedback({ type: "error", message });
    } finally {
      setLoading(false);
    }
  };

  const focus = "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#54735B]";
  const field = "w-full rounded-[14px] border border-[#DFE3D9] bg-[#F8F9F5] py-3.5 pl-12 pr-4 text-sm text-[#203D30] outline-none transition placeholder:text-[#929B8B] hover:border-[#C1CCB7] focus:border-[#718462] focus:bg-white focus:ring-4 focus:ring-[#718462]/10 disabled:opacity-60";
  const enter = (delay = 0) => ({
    initial: { opacity: 0, y: reduceMotion ? 0 : 16 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: reduceMotion ? 0 : 0.65, delay: reduceMotion ? 0 : delay },
  });

  return (
    <div className="min-h-svh bg-[#F7F6F2] font-sans text-[#203D30] antialiased selection:bg-[#DCE5CA] [&_button]:cursor-pointer [&_button:disabled]:cursor-wait">
      <div className="mx-auto max-w-[1280px] px-5 sm:px-10 lg:px-14">
        <header className="flex items-center justify-between border-b border-[#203D30]/10 py-6">
          <button type="button" onClick={onBack} aria-label="Back to RapidCart welcome" className={`flex items-center gap-2.5 rounded-sm ${focus}`}>
            <span className="flex h-10 w-10 items-center justify-center rounded-[13px] bg-[#203D30] text-[#E1E9CB]"><FormIcon kind="bag" className="h-[22px] w-[22px]" /></span>
            <span className="text-[23px] font-semibold tracking-[-1.1px]">rapidcart<span className="text-[#8B996E]">.</span></span>
          </button>
          <span className="flex items-center gap-2 text-[10px] font-medium tracking-[0.12em] text-[#748168]"><span className="h-1.5 w-1.5 rounded-full bg-[#8B9C72]" />YOUR FRESH START</span>
        </header>

        <main className="grid items-center gap-10 py-8 sm:py-12 lg:min-h-[calc(100svh-155px)] lg:grid-cols-[0.95fr_1fr] lg:gap-20 lg:py-10" aria-labelledby="register-heading">
          <motion.aside {...enter()} aria-label="Fresh groceries, delivered" className="relative hidden min-h-[620px] overflow-hidden rounded-[28px] bg-[#203D30] shadow-[0_20px_60px_-40px_rgba(32,61,48,0.5)] lg:block">
            <Image src="https://images.unsplash.com/photo-1619566636858-adf3ef46400b?auto=format&fit=crop&w=1100&q=85" alt="A colourful selection of fresh fruit" fill sizes="480px" unoptimized priority className="object-cover" />
            <div className="absolute inset-0 bg-linear-to-t from-[#102A1D] via-[#183B28]/30 to-black/5" />
            <span className="absolute left-8 top-8 rounded-full border border-white/30 bg-white/15 px-4 py-2 text-[10px] font-medium tracking-[0.15em] text-white backdrop-blur-md">FRESH BY NATURE.</span>
            <div className="absolute inset-x-9 bottom-10 text-white">
              <span className="mb-5 block h-px w-10 bg-[#DCE6C7]/60" />
              <h2 className="text-[46px] leading-[1.08] font-medium tracking-[-0.055em]">Good food.<br /><span className="font-serif font-normal italic text-[#DCE6C7]">Better days.</span></h2>
              <p className="mt-5 max-w-64 text-sm leading-7 text-white/75">Your favourites, delivered.<br />Your time, well spent.</p>
              <div className="mt-9 flex items-center gap-2.5 border-t border-white/20 pt-5 text-[11px] text-[#DEE7D5]"><FormIcon kind="bag" className="h-4 w-4" />Everyday essentials. One simple account.</div>
            </div>
          </motion.aside>

          <motion.section {...enter(0.12)} className="mx-auto w-full max-w-[460px]">
            <button type="button" onClick={onBack} className={`mb-7 inline-flex items-center gap-2 rounded-sm text-xs font-medium text-[#78816E] transition hover:text-[#203D30] ${focus}`}><FormIcon kind="arrow" className="h-4 w-4 rotate-180" />Back to welcome</button>
            <div className="rounded-[28px] border border-[#E2E6DB] bg-[#FFFEFB] p-6 shadow-[0_20px_70px_-35px_rgba(32,61,48,0.18)] sm:p-9">
              <p className="mb-4 text-[10px] font-semibold tracking-[0.2em] text-[#879571]">LET&apos;S GET YOU STARTED</p>
              <h1 id="register-heading" className="text-[32px] leading-tight font-medium tracking-[-0.055em] sm:text-[36px]">Create your account<span className="text-[#8B996E]">.</span></h1>
              <p className="mt-3 text-[13px] leading-6 text-[#78816E]">Just a few details. A fresher everyday awaits.</p>

              <GoogleAuthButton intent="signup" disabled={loading} />

              <form method="post" onSubmit={handleRegister} onInput={() => setFeedback(null)}>
                <fieldset disabled={loading} className="space-y-5">
                  <legend className="sr-only">Account details</legend>
                  <div>
                    <label htmlFor="register-name" className="mb-2 block text-xs font-medium">Full name</label>
                    <div className="relative"><FormIcon kind="user" className="pointer-events-none absolute left-4 top-4 h-[18px] w-[18px] text-[#8A987D]" /><input id="register-name" name="name" autoComplete="name" required maxLength={100} placeholder="Your full name" className={field} /></div>
                  </div>
                  <div>
                    <label htmlFor="register-email" className="mb-2 block text-xs font-medium">Email address</label>
                    <div className="relative"><FormIcon kind="mail" className="pointer-events-none absolute left-4 top-4 h-[18px] w-[18px] text-[#8A987D]" /><input id="register-email" name="email" type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} required maxLength={254} aria-invalid={feedback?.type === "email"} aria-describedby="register-email-hint" placeholder="Your email address" className={field} /></div>
                    {feedback?.type === "email" ? (
                      <p id="register-email-hint" role="alert" className="mt-2 text-xs leading-5 text-[#963E29]">{feedback.message}</p>
                    ) : (
                      <p id="register-email-hint" className="mt-2 text-[11px] text-[#61715B]">Use a permanent email address you can access.</p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="register-password" className="mb-2 block text-xs font-medium">Password</label>
                    <div className="relative">
                      <FormIcon kind="lock" className="pointer-events-none absolute left-4 top-4 h-[18px] w-[18px] text-[#8A987D]" />
                      <input id="register-password" name="password" type={showPassword ? "text" : "password"} autoComplete="new-password" required minLength={6} maxLength={72} aria-describedby="register-password-hint" placeholder="Create a password" className={`${field} pr-14`} />
                      <button type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} aria-controls="register-password" className={`absolute right-2 top-1.5 flex h-10 w-10 items-center justify-center rounded-lg text-[#829175] transition hover:bg-[#E9EEDF] hover:text-[#203D30] ${focus}`}><FormIcon kind={showPassword ? "eyeOff" : "eye"} className="h-[18px] w-[18px]" /></button>
                    </div>
                    <p id="register-password-hint" className="mt-2 text-[11px] text-[#78816E]">Use at least 6 characters.</p>
                  </div>
                </fieldset>

                <motion.button
                  type="submit"
                  disabled={loading}
                  aria-busy={loading}
                  whileHover={reduceMotion || loading ? undefined : { y: -2 }}
                  whileTap={reduceMotion || loading ? undefined : { scale: 0.985 }}
                  className={`mt-7 flex w-full items-center justify-center gap-3 rounded-full bg-[#203D30] px-6 py-4 text-sm font-medium text-white shadow-[0_8px_20px_-10px_rgba(32,61,48,0.4)] transition-colors hover:bg-[#2D5340] disabled:opacity-65 ${focus}`}
                >
                  {loading ? "Creating account..." : "Create account"}
                  {!loading && <FormIcon kind="arrow" className="h-4 w-4" />}
                </motion.button>
                {feedback && feedback.type !== "email" && (
                  <p
                    role={feedback.type === "error" ? "alert" : "status"}
                    className={feedback.type === "error"
                      ? "mt-4 text-center text-sm text-[#963E29]"
                      : "mt-4 text-center text-sm text-[#285F3C]"}
                  >
                    {feedback.message}
                  </p>
                )}
              </form>

              <p className="mt-6 text-center text-xs leading-6 text-[#78816E]">
                Already have an account?{" "}
                <Link href="/login" className={`rounded-sm font-semibold text-[#203D30] underline decoration-[#A8B69A] underline-offset-4 transition hover:text-[#668151] disabled:opacity-60 ${focus}`}>
                  Sign in
                </Link>
              </p>

            </div>
            <div className="mt-6 flex items-center justify-center gap-2 text-[10px] tracking-wide text-[#8B9581]"><FormIcon kind="bag" className="h-3.5 w-3.5" />A little more fresh. A little more life.</div>
          </motion.section>
        </main>
      </div>
    </div>
  );
}