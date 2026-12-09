import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { SESSION_COOKIE, createRoomSessionToken } from "@/lib/auth";
import { createRoom } from "@/lib/game-store";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { code?: string };
    const code = body.code ?? "";
    const playerId = randomUUID();
    const game = createRoom(code, playerId);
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
    if (message === "ROOM_ALREADY_EXISTS") {
      return NextResponse.json(
        { error: "این رمز قبلاً انتخاب شده است. رمز دیگری وارد کنید." },
        { status: 409 },
      );
    }
    if (message === "CODE_TOO_SHORT") {
      return NextResponse.json(
        { error: "رمز اتاق باید حداقل ۲ کاراکتر باشد." },
        { status: 400 },
      );
    }
    if (message === "CODE_TOO_LONG") {
      return NextResponse.json(
        { error: "رمز اتاق نباید بیشتر از ۴۰ کاراکتر باشد." },
        { status: 400 },
      );
    }
    return NextResponse.json(
      { error: "خطا در ساخت اتاق." },
      { status: 500 },
    );
  }
}
