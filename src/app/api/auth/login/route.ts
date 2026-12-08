import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import {
  SESSION_COOKIE,
  createSessionToken,
  verifyPassword,
} from "@/lib/auth";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { password?: string };
    const password = body.password ?? "";

    if (!process.env.CHESS_PASSWORD) {
      return NextResponse.json(
        { error: "رمز عبور سرور تنظیم نشده است." },
        { status: 500 },
      );
    }

    if (!verifyPassword(password)) {
      return NextResponse.json(
        { error: "رمز عبور اشتباه است." },
        { status: 401 },
      );
    }

    const playerId = randomUUID();
    const token = await createSessionToken(playerId);
    const response = NextResponse.json({ ok: true, playerId });

    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });

    return response;
  } catch {
    return NextResponse.json(
      { error: "خطا در ورود." },
      { status: 500 },
    );
  }
}
