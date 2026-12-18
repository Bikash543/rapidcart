import connectDb from "@/lib/db";
import { signupEmailIssue } from "@/lib/signupEmail";
import User from "@/models/user.model";
import bcrypt from "bcryptjs";
import { mongo } from "mongoose";
import { NextResponse } from "next/server";

function reply(message: string, status: number) {
  return NextResponse.json({ message }, { status });
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = body?.password;

  if (!name || name.length > 100) {
    return reply("Enter a name between 1 and 100 characters.", 400);
  }

  if (typeof password !== "string" || password.length < 6) {
    return reply("Use at least 6 characters for your password.", 400);
  }

  if (bcrypt.truncates(password)) {
    return reply("Your password is too long. Use at most 72 bytes.", 400);
  }

  try {
    const issue = await signupEmailIssue(email);
    if (issue) return NextResponse.json({ message: issue.message, field: "email" }, { status: issue.status });

    await connectDb();
    // Older accounts may have been registered with capital letters.
    if (await User.exists({ email }).collation({ locale: "en", strength: 2 })) {
      return reply("An account with this email already exists. Please sign in.", 409);
    }
    const hashedPassword = await bcrypt.hash(password, 10);
    await User.create({ name, email, password: hashedPassword });

    return reply("Account created. You can now sign in.", 201);
  } catch (error) {
    // The unique email index also catches two requests submitted at the same time.
    if (error instanceof mongo.MongoServerError && error.code === 11000) {
      return reply("An account with this email already exists. Please sign in.", 409);
    }

    console.error("Registration failed", error instanceof Error ? error.name : "Unknown error");
    return reply("Unable to create your account right now. Please try again later.", 500);
  }
}
