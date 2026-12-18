// Run with npm test.
// Only in-memory collections are used. No credentials, servers or network.
const { test } = await import("node:test");
const assert = await import("node:assert/strict");
const { readFileSync } = await import("node:fs");
import path from "node:path";
import { fileURLToPath } from "node:url";
const app = fileURLToPath(new URL("../", import.meta.url));
import ts from "typescript";
const crypto = await import("node:crypto");

class StoreError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}
class MongoServerError extends Error {}
const deps = {
  "node:crypto": crypto,
  mongoose: { mongo: { MongoServerError } },
  "./store": { getCatalog: db => db.catalogs.findOne(), StoreError },
};

for (const name of ["catalog", "inventory", "delivery", "storeChanges"]) {
  const source = readFileSync(path.join(app, "src/lib", name + ".ts"), "utf8");
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  new Function("exports", "require", code)(exports, key => deps[key] ?? {});
  deps["./" + name] = exports;
}
const { applyChange } = deps["./storeChanges"];
const { placeOrder, cancelReservation } = deps["./inventory"];
const conflict = err => err instanceof StoreError && err.status === 409;

function fixture() {
  let catalog = {
    _id: "store", version: 7, nextId: 22, minutes: 30,
    products: [{ id: 20, name: "Gala apple", size: "500 g", price: 120, stock: 10, category: 0, unavailable: false }],
  };
  let order;
  const grocery = () => catalog.products[0];
  const db = {
    id: "owner", name: "Customer", phone: "1234567890",
    client: { withSession: callback => callback({ withTransaction: work => work({}) }) },
    catalogs: {
      findOne: async () => structuredClone(catalog),
      replaceOne: async (filter, next) => {
        assert.equal(filter.version, catalog.version);
        catalog = next;
        return { matchedCount: 1 };
      },
      updateOne: async (_filter, update) => {
        grocery().stock = update.$set["products.0.stock"];
        catalog.stockRevision = (catalog.stockRevision || 0) + 1;
      },
    },
    orders: {
      findOne: async filter => order && Object.entries(filter).every(([key, val]) => order[key] === val)
        ? structuredClone(order) : null,
      updateOne: async (_filter, update) => {
        if (update.$setOnInsert) {
          if (order) return { upsertedCount: 0 };
          order = structuredClone(update.$setOnInsert);
          return { upsertedCount: 1 };
        }
        Object.assign(order, update.$set);
        return { matchedCount: 1 };
      },
    },
  };
  const request = { action: "order", items: [{ id: 20, quantity: 3 }], address: "Address A", requestId: crypto.randomUUID() };
  return {
    db, grocery, order: () => structuredClone(order),
    buy: overrides => applyChange(db, { ...request, version: catalog.version, ...overrides }),
    cancel: () => applyChange(db, { action: "status", id: order.id, status: "Cancelled" }),
    edit: props => applyChange({ ...db, admin: true }, {
      action: "product", product: { ...grocery(), ...props },
      expectedStock: grocery().stock, version: catalog.version, generate: false,
    }),
  };
}

test("only the original address and items can confirm an existing cash order", async () => {
  const { buy, edit, grocery } = fixture();
  const id = await buy();
  assert.equal(await buy({ address: "  Address A  " }), id);
  for (const override of [
    { address: "Address B" }, { items: [] }, { items: [null] },
    { items: [{ id: 20, quantity: 2 }] }, { items: [{ id: 21, quantity: 3 }] },
  ]) await assert.rejects(buy(override), conflict);
  assert.equal(grocery().stock, 7);
  await edit({ price: 99 });
  assert.equal(await buy({ version: 7 }), id);
});

test("matched upserts and duplicate-key races verify details without reserving twice", async () => {
  for (const tracked of [true, false]) {
    const { db, buy, order, edit, grocery } = fixture();
    if (!tracked) await edit({ stock: undefined });
    await buy();
    for (const duplicateKey of [false, true]) {
      if (duplicateKey) db.orders.updateOne = async () => { throw Object.assign(new MongoServerError(), { code: 11000 }); };
      await placeOrder(db, order(), 7);
      await assert.rejects(placeOrder(db, { ...order(), address: "Address B" }, 7), conflict);
    }
    assert.equal(grocery().stock, tracked ? 7 : undefined);
  }
});

test("cancel or expired checkout cannot credit a different pack or a reset stock count", async () => {
  for (const changes of [
    [{ name: "Fresh pears", size: "2 kg", stock: 4 }], [{ size: "250 g" }], [{ name: "Other" }],
    [{ stock: undefined }, { stock: 4 }], [{ size: "250 g" }, { size: "500 g" }],
  ]) {
    for (const expired of [false, true]) {
      const { db, order, buy, edit, grocery, cancel } = fixture();
      await buy();
      for (const props of changes) await edit(props);
      const before = grocery().stock;
      if (expired) await cancelReservation(db, order(), async () => {});
      else await cancel();
      assert.equal(grocery().stock, before);
    }
  }
});

test("legacy and newly tracked packs still restock once after price or visibility changes", async () => {
  for (const newPack of [false, true]) {
    const { buy, edit, grocery, cancel } = fixture();
    if (newPack) await edit({ size: "1 kg" });
    await buy();
    await edit({ price: 99, stock: 4, unavailable: true });
    await cancel();
    assert.equal(grocery().stock, 7);
    await assert.rejects(cancel());
    assert.equal(grocery().stock, 7);
  }
});
