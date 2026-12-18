import { collections } from "@/lib/store";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!/^[a-f0-9]{64}$/.test(id)) return new Response(null, { status: 404 });
  const { photos } = await collections();
  const photo = await photos.findOne({ _id: id });
  if (!photo) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(photo.bytes.buffer), {
    headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
  });
}
