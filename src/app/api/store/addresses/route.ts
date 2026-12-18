import { randomUUID } from "node:crypto";
import { mongo } from "mongoose";
import { addressLabels, maxAddresses, type AddressBookData, type SavedAddress } from "@/lib/addresses";
import connectDb from "@/lib/db";
import { getShopper, StoreError } from "@/lib/store";

const headers = { "Cache-Control": "private, no-store" };
type Book = AddressBookData & { _id: string };
type Body = Record<string, unknown>;

async function readChange(request: Request): Promise<Body> {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json" ||
      request.headers.get("sec-fetch-site") === "cross-site") throw new StoreError("Invalid request.", 403);
  if (!request.body) throw new StoreError("Missing address details.");
  const reader = request.body.getReader();
  const buffer = new Uint8Array(4096);
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (size + value.byteLength > buffer.length) {
      await reader.cancel();
      throw new StoreError("Address details too long.", 413);
    }
    buffer.set(value, size);
    size += value.byteLength;
  }
  const data = await new Response(buffer.subarray(0, size)).json().catch(() => null);
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new StoreError("Invalid request.");
  return data;
}

function clean(value: unknown, max: number) {
  if (typeof value !== "string" || value.trim().length > max || /[\p{Cc}]/u.test(value)) {
    throw new StoreError("Check the address and custom name.");
  }
  return value.trim();
}

function applyChange(addresses: SavedAddress[], body: Body) {
  const { action, id, isDefault } = body;
  const current = addresses.find(entry => entry.id === id);
  if (action !== "add" && !current) throw new StoreError("Saved address not found.", 404);

  if (action === "delete") {
    addresses = addresses.filter(entry => entry.id !== id);
  } else if (action === "default") {
    addresses = addresses.map(entry => ({ ...entry, isDefault: entry.id === id }));
  } else if (action === "add" || action === "edit") {
    if (action === "add" && addresses.length >= maxAddresses) {
      throw new StoreError("Remove an address before adding another.");
    }
    const label = addressLabels.find(option => option === body.label);
    if (!label || (isDefault !== undefined && typeof isDefault !== "boolean")) {
      throw new StoreError("Choose a valid address label and default option.");
    }
    const address = clean(body.address, 180);
    const name = clean(body.name ?? "", 30);
    if (address.length < 4) throw new StoreError("Enter an address with at least 4 characters.");
    const entryId = action === "add" ? randomUUID() : current!.id;
    if (addresses.some(entry => entry.id !== entryId && entry.address.toLowerCase() === address.toLowerCase())) {
      throw new StoreError("This address is already saved.");
    }
    const entry = { id: entryId, label, name, address, isDefault: isDefault === true || (action === "edit" && !!current?.isDefault) };
    if (entry.isDefault) addresses = addresses.map(row => ({ ...row, isDefault: false }));
    if (action === "add") addresses.push(entry);
    else addresses = addresses.map(row => row.id === entry.id ? entry : row);
  } else {
    throw new StoreError("Invalid address update.");
  }

  // The first save and deletion of the default both need a replacement.
  if (addresses.length && !addresses.some(entry => entry.isDefault)) addresses[0].isDefault = true;
  return addresses;
}

function conflict(): never {
  throw new StoreError("Your addresses changed. Reload them and try again.", 409);
}

async function handle(request: Request) {
  try {
    const shopper = await getShopper();
    if (shopper.admin || shopper.courier) throw new StoreError("A customer account is required.", 403);
    const books = (await connectDb()).db!.collection<Book>("addressBooks");
    // The signed session is the only source of the address book owner.
    const _id = shopper.id;
    const book = await books.findOne({ _id }) ?? { _id, addresses: [], version: 0 };
    if (request.method === "POST") {
      const change = await readChange(request);
      if (change.version !== book.version) conflict();
      book.addresses = applyChange(book.addresses, change);
      const version = book.version++;
      try {
        const result = await books.replaceOne({ _id, version }, book, { upsert: version === 0 });
        if (!result.matchedCount && !result.upsertedCount) conflict();
      } catch (error) {
        if (error instanceof mongo.MongoServerError && error.code === 11000) conflict();
        throw error;
      }
    }
    return Response.json({ addresses: book.addresses, version: book.version }, { headers });
  } catch (error) {
    const failure = error instanceof StoreError ? error : new StoreError("Couldn’t access saved addresses. Please retry.", 503);
    return Response.json({ message: failure.message }, { status: failure.status, headers });
  }
}

export { handle as GET, handle as POST };
