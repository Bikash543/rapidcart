export const roleLabels = {
  user: "User",
  admin: "Admin",
  deliveryBoy: "Delivery partner",
} as const;

export type Role = keyof typeof roleLabels;

export function isRole(value: unknown): value is Role {
  return value === "user" || value === "admin" || value === "deliveryBoy";
}

// Accept a ten-digit local number or an international number with a country code.
export function normalizePhone(value: unknown) {
  if (typeof value !== "string" || value.length > 32) return "";
  const phone = value.trim().replace(/[ ()-]/g, "");
  return /^(?:\d{10}|\+[1-9]\d{7,14})$/.test(phone) ? phone : "";
}
