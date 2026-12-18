"use client";

import { motion, useReducedMotion } from "motion/react";
import { useActionState, useState } from "react";
import { normalizePhone, roleLabels, type Role } from "@/lib/profile";

type Props = {
  saveAction: (error: string, form: FormData) => Promise<string>;
  assignedRole?: Role;
  initialMobile: string;
};

const roles: Role[] = ["user", "admin", "deliveryBoy"];

function RoleIcon({ role }: { role: Role }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 56 48" className="h-12 w-14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {role === "user" && (
        <>
          <path fill="#ADC678" d="M21 21C22 12 17 6 9 6c0 8 4 13 12 15Zm2 0C20 11 27 4 36 4c-1 9-4 14-13 17Z" />
          <path fill="#EEAF67" d="M31 27 39 9a4 4 0 0 1 7 4l-8 17Z" />
          <path d="m38 12 3 2m-6 4 3 2" />
          <path fill="#FAE4B1" d="M10 19h36l-4 24H14Z" />
          <path d="M21 25a7 7 0 0 0 14 0" />
        </>
      )}
      {role === "admin" && (
        <>
          <path fill="#FFF6DE" d="M10 19h36v23H10z" />
          <path fill="#B4CA91" d="M6 18 12 7h32l6 11v2a5.5 5.5 0 0 1-11 0 5.5 5.5 0 0 1-11 0 5.5 5.5 0 0 1-11 0 5.5 5.5 0 0 1-11 0Z" />
          <path d="m17 20 3-13m8 13V7m11 13L36 7M7 42h42" />
          <path fill="#F4B872" d="M16 29h10v13H16z" />
          <path fill="#C7D9BD" d="M32 29h8v7h-8z" />
        </>
      )}
      {role === "deliveryBoy" && (
        <>
          <circle cx="13" cy="37" r="6" fill="#FFF9EA" />
          <circle cx="44" cy="37" r="6" fill="#FFF9EA" />
          <path fill="#B4CA91" d="M5 33c0-8 5-13 13-13h7l-2 9h9l6-11 6 13-10 6H20a7 7 0 0 0-7-7c-3 0-6 1-8 3Z" />
          <path d="m44 37-8-25h-5m-15 8h11" strokeWidth="2.4" />
          <path fill="#F4B872" d="M5 8h15v12H5z" />
          <path d="M12 8v5m26 1 5-2" />
          <path fill="#FAE4B1" d="M38 10q1-4 6-3v7h-5Z" />
        </>
      )}
    </svg>
  );
}

export default function EditRoleMobile({ saveAction, assignedRole, initialMobile }: Props) {
  const [role, setRole] = useState<Role | "">(assignedRole ?? "");
  const [mobile, setMobile] = useState(initialMobile);
  const [invite, setInvite] = useState("");
  const [showError, setShowError] = useState(true);
  const [error, submit, pending] = useActionState(saveAction, "");
  const reduceMotion = useReducedMotion();
  const needsInvite = role === "admin" && !assignedRole;
  const validNumber = normalizePhone(mobile);
  const canContinue = !!role && !!validNumber && (!needsInvite || !!invite.trim());
  const field = "w-full rounded-[14px] border border-[#DCE2D4] bg-[#F8F9F5] px-4 py-3.5 text-base text-[#203D30] outline-none transition placeholder:text-[#879285] focus:border-[#65835C] focus:bg-white focus:ring-4 focus:ring-[#718462]/10";

  return (
    <motion.section
      initial={reduceMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      aria-labelledby="setup-heading"
      className="w-full max-w-[550px] rounded-[28px] border border-[#DFE4D8] bg-[#FFFEFB] px-5 py-7 shadow-[0_20px_65px_-35px_rgba(32,61,48,0.20)] sm:p-10"
    >
      <p className="text-[11px] font-semibold tracking-[0.17em] text-[#647858] uppercase">Account setup</p>
      <h1 id="setup-heading" className="mt-3 text-[32px] leading-tight font-medium tracking-[-0.055em] sm:text-[38px]">
        Finish your profile<span className="text-[#8B996E]">.</span>
      </h1>

      <form action={submit} onChange={() => setShowError(false)} onSubmit={() => setShowError(true)} className="mt-7 space-y-6">
        {assignedRole ? (
          <div className="flex items-center gap-4 rounded-2xl bg-[#EFF3E8] p-3">
            <RoleIcon role={assignedRole} />
            <p className="text-sm font-medium">{roleLabels[assignedRole]} account</p>
            <input type="hidden" name="role" value={assignedRole} />
          </div>
        ) : (
          <fieldset disabled={pending}>
            <legend className="mb-3 text-sm font-medium">Choose your role</legend>
            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              {roles.map((option) => (
                <label key={option} className="relative cursor-pointer">
                  <input
                    className="peer sr-only"
                    type="radio"
                    name="role"
                    required
                    value={option}
                    checked={role === option}
                    onChange={() => {
                      setRole(option);
                      setInvite("");
                    }}
                  />
                  <span className="flex h-full flex-col items-center gap-2 rounded-2xl border border-[#DCE2D4] px-1 pt-6 pb-4 text-center text-xs font-medium transition hover:border-[#91A784] peer-checked:border-[#335B41] peer-checked:bg-[#EEF4E7] peer-checked:ring-1 peer-checked:ring-[#335B41] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 sm:text-sm">
                    <RoleIcon role={option} />
                    {roleLabels[option]}
                  </span>
                  <span aria-hidden="true" className="absolute top-2 right-2 grid size-4 place-items-center rounded-full border border-[#C9D3C3] bg-white text-transparent peer-checked:border-[#254C34] peer-checked:bg-[#254C34] peer-checked:text-white">
                    <svg viewBox="0 0 16 16" className="size-3" fill="none" stroke="currentColor" strokeWidth="2"><path d="m3 8 3 3 7-7" /></svg>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {role === "deliveryBoy" && (
          <p className="rounded-xl bg-[#EFF3E8] px-4 py-3 text-sm text-[#355840]">
            A store admin will need to approve your account before you can receive deliveries.
          </p>
        )}

        {needsInvite && (
          <div>
            <label htmlFor="invite" className="mb-2 block text-sm font-medium">Admin invite code</label>
            <input id="invite" name="invite" type="password" autoComplete="off" maxLength={128}
              value={invite} onChange={(event) => setInvite(event.target.value)}
              required disabled={pending} className={field} placeholder="Enter your private code" />
          </div>
        )}

        <div>
          <label htmlFor="mobile" className="mb-2 block text-sm font-medium">Phone number</label>
          <div className="relative">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="absolute top-1/2 left-4 size-5 -translate-y-1/2 text-[#718462]" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
              <path d="M6 3H4a2 2 0 0 0-2 2c0 9 8 17 17 17a2 2 0 0 0 2-2v-3l-5-2-2 2a15 15 0 0 1-7-7l2-2-2-5Z" />
            </svg>
            <input id="mobile" name="mobile" type="tel" inputMode="tel" autoComplete="tel"
              value={mobile} onChange={(event) => setMobile(event.target.value)}
              required disabled={pending} maxLength={32} aria-describedby="phone-hint"
              className={field + " pl-12"} placeholder="Enter your phone number" />
          </div>
          <p id="phone-hint" className="mt-2 text-xs leading-5 text-[#63735E]">
            Use 10 digits or include your country code with +.
          </p>
        </div>

        {!pending && showError && error && <p role="alert" className="text-sm text-[#963E29]">{error}</p>}
        <button
          type="submit"
          disabled={!canContinue || pending}
          aria-busy={pending}
          className="flex w-full cursor-pointer items-center justify-center gap-3 rounded-full bg-[#203D30] px-6 py-4 text-sm font-medium text-white transition hover:bg-[#2D5340] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#54735B] disabled:cursor-not-allowed disabled:bg-[#E2E7DE] disabled:text-[#667366]"
        >
          {pending ? "Saving..." : "Go to home"}
          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14m-6-6 6 6-6 6" /></svg>
        </button>
      </form>
    </motion.section>
  );
}
