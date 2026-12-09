import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { SESSION_COOKIE, createRoomSessionToken } from "@/lib/auth";
import { joinRoom } from "@/lib/game-store";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { code?: string };
    const code = body.code ?? "";
    const playerId = randomUUID();
    const game = joinRoom(code, playerId);
    const token = await createRoomSessionToken(playerId, game.code);

    const response = NextResponse.json({ ok: true, game });
    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24,
    });
    return response;
  } catch (error) {
    const message = error instanceof Error ? error.message : "ERROR";
    if (message === "ROOM_NOT_FOUND") {
      return NextResponse.json(
        { error: "اتاقی با این رمز پیدا نشد." },
        { status: 404 },
      );
    }
    if (message === "ROOM_FULL") {
      return NextResponse.json(
        { error: "ظرفیت این اتاق تکمیل است." },
        { status: 409 },
      );
    }
    if (message === "CODE_TOO_SHORT") {
      return NextResponse.json(
        { error: "رمز اتاق را وارد کنید." },
        { status: 400 },
      );
    }
    return NextResponse.json(
      { error: "خطا در ورود به اتاق." },
      { status: 500 },
    );
  }
}
