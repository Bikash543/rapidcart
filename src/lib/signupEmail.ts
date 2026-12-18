import "server-only";
import { Resolver } from "node:dns/promises";
import { isDisposableEmailDomain } from "disposable-email-domains-js";

const label = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const localPart = /^[a-z0-9!#$%&'*+/=?^_`{|}~.-]+$/;
const reserved = /(?:^|\.)(?:example\.(?:com|org|net)|example|invalid|test|localhost|local|internal|onion|arpa)$/;
const commonPlaceholders = /^(?:test|dummy|fake|example)(?:[._-]?\d+)?(?:\+.*)?$/;
const publicMail = /^(?:gmail|googlemail|yahoo|hotmail|outlook|icloud|test|dummy|fake)\.com$/;
const extraTemporary = /(?:^|\.)(?:tempmail\.(?:com|net|io|dev)|temp-mail\.io)$/;
const mailDomains = new Map<string, number>();

// Only the domain goes to DNS. Mail records cannot establish who owns an inbox.
async function hasMailServer(domain: string) {
  if ((mailDomains.get(domain) ?? 0) > Date.now()) return true;
  const dns = new Resolver({ timeout: 2000, tries: 2 });
  try {
    const records = await dns.resolveMx(domain);
    // A null MX explicitly says this domain does not receive email.
    const usable = records.some(({ exchange }) => exchange && exchange !== ".");
    if (usable) {
      if (mailDomains.size >= 512) mailDomains.clear();
      mailDomains.set(domain, Date.now() + 5 * 60_000);
    }
    return usable;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOTFOUND" || code === "ENODATA") return false;
    return null;
  }
}

export async function signupEmailIssue(email: string) {
  const invalid = { status: 400, message: "Enter a valid email address." };
  if (email.length > 254) return invalid;
  const [name, domain, extra] = email.trim().toLowerCase().split("@");
  if (!name || !domain || extra !== undefined || name.length > 64 ||
      !localPart.test(name) || name.startsWith(".") || name.endsWith(".") || name.includes("..") ||
      !domain.split(".").every(part => label.test(part)) || !/\.(?:[a-z]{2,63}|xn--[a-z0-9-]+)$/.test(domain)) {
    return invalid;
  }
  if (reserved.test(domain) || (publicMail.test(domain) && commonPlaceholders.test(name)) ||
      extraTemporary.test(domain) || isDisposableEmailDomain(domain)) {
    return { status: 400, message: "Use your regular email address. Temporary and test addresses aren’t accepted." };
  }
  const allowed = await hasMailServer(domain);
  if (allowed === null) return { status: 503, message: "We couldn’t check your email domain. Please try again shortly." };
  if (!allowed) return { status: 400, message: "We couldn’t find a mail server for this domain. Check your email address." };
}
