import { timingSafeEqual } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth, signOut, updateSession } from "@/auth";
import Storefront from "@/components/Storefront";
import PartnerDashboard from "@/components/PartnerDashboard";
import StoreProvider from "@/redux/StoreProvider";
import EditRoleMobile from "@/components/EditRoleMobile";
import connectDb from "@/lib/db";
import { isRole, normalizePhone, roleLabels } from "@/lib/profile";
import { collections, snapshot } from "@/lib/store";
import User from "@/models/user.model";

function validAdminInvite(code: FormDataEntryValue | null) {
  const expected = process.env.ADMIN_INVITE_CODE?.trim();
  if (!expected || typeof code !== "string") return false;
  const received = Buffer.from(code.trim());
  const secret = Buffer.from(expected);
  return received.length === secret.length && timingSafeEqual(received, secret);
}

async function getProfile(id: string) {
  await connectDb();
  return User.findById(id).select("name mobile role deliveryApproved").lean();
}

async function saveProfile(_previousError: string, form: FormData) {
  "use server";

  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const role = form.get("role");
  const mobile = normalizePhone(form.get("mobile"));
  if (!isRole(role)) return "Please choose a role.";
  if (!mobile) return "Enter a 10-digit number or include your country code with +.";

  try {
    const profile = await getProfile(session.user.id);
    if (!profile) return "Account unavailable. Please sign out and try again.";

    // This form is for initial setup only. A second tab cannot overwrite a saved profile.
    if (!isRole(profile.role) || !normalizePhone(profile.mobile)) {
      if ((profile.role === "admin" || profile.role === "deliveryBoy") && role !== profile.role) {
        return "Your role is already assigned. Refresh the page to continue.";
      }
      if (role === "admin" && profile.role !== "admin" && !validAdminInvite(form.get("invite"))) {
        return "That admin invite code is invalid. Check the code and try again.";
      }

      const result = await User.updateOne(
        { _id: session.user.id, mobile: profile.mobile ?? null, role: profile.role ?? null },
        { $set: { mobile, role } },
        { runValidators: true },
      );
      if (!result.matchedCount) return "Your details changed. Refresh the page and try again.";
    }

    // Refresh the signed session from the saved account, never from submitted role data.
    await updateSession({});
  } catch {
    return "We couldn’t finish setup. Please try again.";
  }

  revalidatePath("/");
  return "";
}

async function logOut() {
  "use server";
  await signOut({ redirectTo: "/login" });
}

export default async function Home() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const profile = await getProfile(session.user.id).catch(() => null);
  if (profile && isRole(profile.role) && normalizePhone(profile.mobile)) {
    const initial = await snapshot({
      ...await collections(), id: session.user.id, admin: profile.role === "admin",
      courier: profile.role === "deliveryBoy", approved: profile.deliveryApproved === true,
    });
    if (initial.courier) {
      return <PartnerDashboard key={session.user.id} initial={initial}
        name={profile.name || "Delivery partner"} signOutAction={logOut} />;
    }
    return (
      <StoreProvider key={session.user.id}>
        <Storefront
          initial={initial}
          userId={session.user.id}
          name={profile.name || "RapidCart shopper"}
          email={session.user.email || ""}
          role={roleLabels[profile.role]}
          signOutAction={logOut}
        />
      </StoreProvider>
    );
  }

  const assignedRole = profile?.role === "admin" || profile?.role === "deliveryBoy"
    ? profile.role
    : undefined;

  return (
    <div className="min-h-svh bg-[#F7F6F2] font-sans text-[#203D30] antialiased selection:bg-[#DCE5CA]">
      <div className="mx-auto flex min-h-svh max-w-[1280px] flex-col px-5 sm:px-10 lg:px-14">
        <header className="flex items-center justify-between border-b border-[#203D30]/10 py-5 sm:py-6">
          <span className="flex items-center gap-2.5 text-[23px] font-semibold tracking-[-0.06em]">
            <span className="grid size-10 place-items-center rounded-[13px] bg-[#203D30] text-[#E1E9CB]">
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="size-5">
                <path d="M5 7h14l1 14H4L5 7Z" /><path d="M8 10V7a4 4 0 0 1 8 0v3" />
              </svg>
            </span>
            <span>rapidcart<span className="text-[#8B996E]">.</span></span>
          </span>
          <form action={logOut}>
            <button className="cursor-pointer rounded-full border border-[#203D30]/20 px-5 py-2.5 text-xs font-medium transition hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-4">
              Sign out
            </button>
          </form>
        </header>

        <main className="flex flex-1 items-center justify-center py-7 sm:py-12">
          {!profile ? (
            <p role="alert">We couldn’t load your profile. Refresh this page or sign out and try again.</p>
          ) : (
            <EditRoleMobile
              saveAction={saveProfile}
              assignedRole={assignedRole}
              initialMobile={profile.mobile ?? ""}
            />
          )}
        </main>
      </div>
    </div>
  );
}
