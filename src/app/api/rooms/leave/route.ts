import { NextResponse } from "next/server";
import { SESSION_COOKIE, readRoomSession } from "@/lib/auth";
import { leaveRoom } from "@/lib/game-store";

export async function POST() {
  const session = await readRoomSession();
  if (session) {
    leaveRoom(session.roomCode, session.playerId);
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return response;
}
