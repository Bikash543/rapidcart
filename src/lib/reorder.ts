import { price, stockLimit, type GroceryOrder, type Product } from "./catalog";
import type { Cart } from "@/redux/cartSlice";

// Repeat into the existing cart using today's catalog. Never substitute a changed pack.
export function repeatItems(items: GroceryOrder["items"], products: Product[], cart: Cart) {
  const byId = new Map(products.map(product => [product.id, product]));
  const next = { ...cart };
  const notes: string[] = [];
  let added = 0;
  let lines = Object.keys(next).length;
  for (const line of items) {
    const product = byId.get(line.id);
    if (!product || !stockLimit(product) || product.name !== line.name || product.size !== line.size) {
      notes.push(line.name + " · Original item unavailable");
      continue;
    }
    const existing = next[line.id] ?? 0;
    if (!existing && lines >= 100) {
      notes.push(line.name + " · Cart is full");
      continue;
    }
    const count = Math.min(line.quantity, stockLimit(product) - existing);
    if (count <= 0) {
      notes.push(line.name + " · Already at the cart limit");
      continue;
    }
    next[line.id] = existing + count;
    added += count;
    if (!existing) lines++;
    if (count < line.quantity) notes.push(line.name + " · Added " + count + " of " + line.quantity);
    if (product.price !== line.price) notes.push(line.name + " · Now " + price(product.price) + " per pack");
  }
  return { next, added, notes };
}
