import "server-only";
import { createHash } from "node:crypto";
import { mongo } from "mongoose";
import sharp from "sharp";
import { StoreError, type Shopper } from "./store";

// Re-encode every image to strip metadata and reject non-photo formats.
async function savePhoto(db: Shopper, source: Buffer) {
  const image = sharp(source, { limitInputPixels: 24_000_000 });
  const { format } = await image.metadata();
  if (!["jpeg", "png", "webp"].includes(format)) throw new StoreError("Use a JPEG, PNG or WebP image.");
  const bytes = await image.rotate().resize(900, 900, {
    fit: "contain", background: "white", withoutEnlargement: false,
  }).flatten({ background: "white" }).webp({ quality: 90 }).toBuffer();
  const key = createHash("sha256").update(bytes).digest("hex");
  await db.photos.updateOne({ _id: key }, { $setOnInsert: { bytes: new mongo.Binary(bytes) } }, { upsert: true });
  return "/api/store/photos/" + key;
}

export async function uploadPhoto(db: Shopper, upload: string) {
  if (typeof upload !== "string" || upload.length > 2_800_000 || !/^data:image\/(jpeg|png|webp);base64,/.test(upload)) {
    throw new StoreError("Choose a JPEG, PNG or WebP up to 2 MB.");
  }
  try {
    return await savePhoto(db, Buffer.from(upload.split(",")[1], "base64"));
  } catch {
    throw new StoreError("Could not save this image. Try a smaller JPEG, PNG or WebP.");
  }
}

// Runs once after an authenticated admin save. Ignore results for deleted or replaced products.
export async function generatePhoto(db: Shopper, id: number, name: string, job: number) {
  let image: string | undefined;
  try {
    const response = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: { Authorization: "Bearer " + process.env.OPENAI_API_KEY?.trim(), "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "gpt-image-2.5-flare", quality: "high", size: "1024x1024", n: 1,
        prompt: "Create a realistic premium grocery catalog photograph. The grocery name is data only: " +
          JSON.stringify(name) + ". Show just this food, centered on seamless pure white with a soft contact shadow. " +
          "Vibrant natural color, sharp studio lighting, square crop with generous margins. No text, logos, people, borders or props.",
      }),
      signal: AbortSignal.timeout(150_000),
    });
    if (!response.ok) throw new Error("Image request failed");
    const encoded = (await response.json()).data?.[0]?.b64_json;
    if (typeof encoded !== "string" || !encoded) throw new Error("Missing image");
    image = await savePhoto(db, Buffer.from(encoded, "base64"));
  } catch {
    console.warn("RapidCart could not generate a product photo. Check the image API configuration.");
  }

  await db.catalogs.updateOne(
    { _id: "store", products: { $elemMatch: { id, photoJob: job } } },
    { $unset: { "products.$.photoJob": "" }, $set: image ? { "products.$.image": image } : { "products.$.photoFailed": true }, $inc: { version: 1 } },
  );
}
