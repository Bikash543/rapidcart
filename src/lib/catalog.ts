// Category indexes are stored in MongoDB. Append new categories to preserve existing IDs.
export const categories = [
  { name: "Fruits", tint: "#fff1d9" },
  { name: "Vegetables", tint: "#e7f3df" },
  { name: "Dairy & Eggs", tint: "#e9f2fb" },
  { name: "Bakery", tint: "#fff0df" },
  { name: "Meat & Fish", tint: "#fbe9e5" },
  { name: "Beverages", tint: "#f0edfa" },
  { name: "Snacks", tint: "#fff5d5" },
  { name: "Pantry", tint: "#f4ede2" },
  { name: "Other", tint: "#e5f3ee" },
];

export const OTHER_CATEGORY = categories.findIndex(category => category.name === "Other");

export function isCategory(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value < categories.length;
}

export const banners = [
  { image: "groceries", title: "Fresh groceries,", accent: "delivered fast.", tag: "Everyday essentials", color: "#e6edbf", wash: "#fafbf5", category: null },
  { image: "fruit", title: "Sweet picks,", accent: "in season.", tag: "Fresh fruit", color: "#fbd6c8", wash: "#fff9f6", category: 0 },
  { image: "bakery", title: "Golden crusts,", accent: "soft centers.", tag: "From the bakery", color: "#fce5c0", wash: "#fdfaf4", category: 3 },
  { image: "greens", title: "Farm fresh,", accent: "full of flavor.", tag: "Garden greens", color: "#d7eddb", wash: "#f6fbf7", category: 1 },
  { image: "juices", title: "Fresh juice,", accent: "by the bottle.", tag: "Cold drinks", color: "#fff0ae", wash: "#fffdf3", category: 5 },
];

// The initial catalog is used until an admin saves their first changes.
export type Product = {
  id: number;
  name: string;
  category: number;
  size: string;
  price: number;
  original?: number;
  image?: string;
  photoJob?: number;
  photoFailed?: boolean;
  unavailable?: boolean;
  stock?: number; // Omit for groceries with no inventory limit.
  stockGeneration?: number; // Catalog version at the last change of tracked pack.
};

export const MAX_STOCK = 999_999;
export const LOW_STOCK = 5;

export function stockLimit(product: Product) {
  return product.unavailable ? 0 : Math.min(99, product.stock ?? 99);
}

export const initialProducts: Product[] = [
  { id: 0, name: "Fresh Strawberries", category: 0, size: "250 g", price: 240, original: 300 },
  { id: 1, name: "Hass Avocados", category: 0, size: "2 pieces", price: 340, original: 400 },
  { id: 2, name: "Fresh Whole Milk", category: 2, size: "1 litre", price: 120 },
  { id: 3, name: "Butter Croissants", category: 3, size: "2 pieces", price: 180, original: 200 },
  { id: 6, name: "Green Broccoli", category: 1, size: "500 g", price: 95 },
  { id: 4, name: "Ripe Bananas", category: 0, size: "1 dozen", price: 150 },
  { id: 5, name: "Vine Tomatoes", category: 1, size: "500 g", price: 60, original: 75 },
  { id: 7, name: "Free Range Eggs", category: 2, size: "6 pieces", price: 140 },
  { id: 8, name: "Salmon Fillets", category: 4, size: "250 g", price: 950 },
  { id: 9, name: "Chicken Breast", category: 4, size: "500 g", price: 360, original: 400 },
  { id: 10, name: "Orange Juice", category: 5, size: "500 ml", price: 180 },
  { id: 11, name: "Watermelon Juice", category: 5, size: "500 ml", price: 160 },
  { id: 12, name: "Chocolate Chip Cookies", category: 6, size: "200 g", price: 195 },
  { id: 13, name: "Salted Potato Chips", category: 6, size: "100 g", price: 85 },
  { id: 14, name: "Basmati Rice", category: 7, size: "1 kg", price: 220 },
  { id: 15, name: "Extra Virgin Olive Oil", category: 7, size: "500 ml", price: 1190 },
];


export const productPhoto = (p: Product) =>
  p.image || (p.id < 16 ? `/market/item-${p.id}.webp` : `/market/category-${p.category}.webp`);

// Direct links are loaded by the browser. The store server never fetches a pasted URL.
export function photoUrl(input: unknown) {
  if (typeof input !== "string" || input.length > 2048) return "";
  try {
    const url = new URL(input.trim());
    return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
  } catch {
    return "";
  }
}

export function discountLabel(current: number, previous?: number) {
  if (!previous || current <= 0 || !Number.isFinite(current) || previous <= current) return "";
  const percent = Math.round((previous - current) * 100 / previous);
  return percent === 0 ? "<1% OFF" : percent === 100 ? ">99% OFF" : percent + "% OFF";
}

export const price = (value: number) => "Rs. " + value.toLocaleString("en-IN");
export const activeStatuses = ["Placed", "Packing", "Out for delivery"] as const;
export type Status = typeof activeStatuses[number] | "Delivered" | "Cancelled";

export function nextStatus(status: Status): Status | undefined {
  if (status === "Placed") return "Packing";
  if (status === "Packing") return "Out for delivery";
  if (status === "Out for delivery") return "Delivered";
}

export type Partner = { id: string; name: string; phone: string; approved: boolean };
export type TrackingPoint = { lat: number; lng: number; accuracy: number; updatedAt: number };

export type ChatMessage = { id: string; text: string; mine: boolean; sentAt: number };

export type GroceryOrder = {
  payment?: "stripe"; // Earlier and cash orders have no payment field.
  refund?: "pending" | "succeeded" | "failed";
  chatSession?: string;
  chatUnread?: number;
  partnerId?: string;
  partnerName?: string;
  accepted?: boolean;
  tracking?: TrackingPoint;
  trackingRevision?: number;
  id: string;
  status: Status;
  placed: number;
  customer: string;
  phone: string;
  address: string;
  total: number;
  minutes: number;
  items: { id: number; name: string; size: string; quantity: number; price: number; stockGeneration?: number }[];
};

export function paymentLabel(order: Pick<GroceryOrder, "payment" | "refund">) {
  if (order.payment !== "stripe") return "Cash on delivery";
  if (order.refund === "pending") return "Refund pending";
  if (order.refund === "succeeded") return "Refunded";
  if (order.refund === "failed") return "Refund failed";
  return "Paid with Stripe";
}

export type StoreData = {
  stripeCurrency?: string;
  stripeTest?: boolean;
  pendingCheckout?: string;
  partners?: Partner[];
  courier?: { approved: boolean };
  version: number;
  products: Product[];
  minutes: number;
  saved: number[];
  orders: GroceryOrder[];
  admin: boolean;
  canGenerate: boolean;
};

export type StoreChange =
  | { action: "approvePartner"; partnerId: string }
  | { action: "assign"; id: string; partnerId: string | null }
  | { action: "accept" | "decline"; id: string }
  | { action: "track"; id: string; point: Omit<TrackingPoint, "updatedAt"> | null }
  | { action: "favorite"; id: number; save: boolean }
  | { action: "import"; ids: number[] }
  | { action: "order"; requestId: string; address: string; version: number; items: { id: number; quantity: number }[] }
  | { action: "status"; id: string; status: Status }
  | { action: "delivery"; version: number; minutes: number }
  | { action: "delete"; version: number; id: number; expectedStock?: number }
  | { action: "product"; version: number; expectedStock?: number; product: Product; upload?: string; imageUrl?: string | null; generate: boolean };
