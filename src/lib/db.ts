import "server-only";
import mongoose from "mongoose";

const cached = global.mongoose ??= { conn: null, promise: null };

export default async function connectDb() {
  if (cached.conn) return cached.conn;
  const url = process.env.MONGODB_URL;
  if (!url) throw new Error("MONGODB_URL is missing");

  // Reuse one pool across requests handled by the same warm server instance.
  cached.promise ??= mongoose.connect(url, {
    serverSelectionTimeoutMS: 10000,
    maxPoolSize: 15,
  }).then(instance => instance.connection);
  try {
    cached.conn = await cached.promise;
    return cached.conn;
  } catch (error) {
    cached.promise = null;
    throw error;
  }
}
