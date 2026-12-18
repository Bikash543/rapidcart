"use client";

import Welcome from "@/components/Welcome";
import RegisterForm from "@/components/RegisterForm";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";


function RegisterSteps() {
  const searchParams = useSearchParams();
  // The URL survives refreshes and browser Back/Forward navigation.
  const step = searchParams.get("step") === "2" ? 2 : 1;
  const reduceMotion = useReducedMotion();

  function changeStep(nextStep: number) {
    const url = new URL(window.location.href);
    if (nextStep === 2) {
      url.searchParams.set("step", "2");
    } else {
      url.searchParams.delete("step");
    }
    url.hash = "";

    // Next.js updates useSearchParams when the browser history changes.
    window.history.pushState(null, "", url.pathname + url.search);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={step}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: reduceMotion ? 0 : 0.18 }}
      >
        {step === 1 ? (
          <Welcome nextStep={changeStep} />
        ) : (
          <RegisterForm onBack={() => changeStep(1)} />
        )}
      </motion.div>
    </AnimatePresence>
  );
}

export default function Register() {
  return (
    <Suspense
      fallback={
        <div role="status" className="flex min-h-svh items-center justify-center bg-[#F7F6F2] text-sm text-[#203D30]">
          Loading...
        </div>
      }
    >
      <RegisterSteps />
    </Suspense>
  );
}