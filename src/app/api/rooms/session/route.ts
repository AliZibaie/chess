import { NextResponse } from "next/server";
import { readRoomSession } from "@/lib/auth";
import { getRoomForPlayer } from "@/lib/game-store";

export async function GET() {
  const session = await readRoomSession();
  if (!session) {
    return NextResponse.json({ active: false });
  }

  try {
    const game = getRoomForPlayer(session.roomCode, session.playerId);
    return NextResponse.json({ active: true, game });
  } catch {
    return NextResponse.json({ active: false });
  }
}
