import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth";
import {
  claimSeat,
  getGameForPlayer,
  makeMove,
  resetGame,
  resign,
} from "@/lib/game-store";

async function withAuth() {
  const session = await readSession();
  if (!session) {
    return null;
  }
  return session;
}

export async function GET() {
  const session = await withAuth();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const state = claimSeat(session.playerId);
  return NextResponse.json(state);
}

export async function POST(request: Request) {
  const session = await withAuth();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      action?: string;
      from?: string;
      to?: string;
      promotion?: "q" | "r" | "b" | "n";
    };

    switch (body.action) {
      case "move": {
        if (!body.from || !body.to) {
          return NextResponse.json(
            { error: "حرکت ناقص است." },
            { status: 400 },
          );
        }
        const state = makeMove(
          session.playerId,
          body.from,
          body.to,
          body.promotion,
        );
        return NextResponse.json(state);
      }
      case "resign":
        return NextResponse.json(resign(session.playerId));
      case "reset":
        return NextResponse.json(resetGame(session.playerId));
      case "sync":
        return NextResponse.json(getGameForPlayer(session.playerId));
      default:
        return NextResponse.json({ error: "اکشن نامعتبر" }, { status: 400 });
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "ERROR";
    const map: Record<string, { status: number; error: string }> = {
      WAITING_FOR_OPPONENT: {
        status: 409,
        error: "منتظر حریف باشید.",
      },
      GAME_OVER: { status: 409, error: "بازی تمام شده است." },
      SPECTATOR: { status: 403, error: "شما بازیکن این میز نیستید." },
      NOT_YOUR_TURN: { status: 409, error: "نوبت شما نیست." },
      ILLEGAL_MOVE: { status: 400, error: "حرکت غیرقانونی است." },
      CANNOT_RESIGN: { status: 409, error: "امکان تسلیم نیست." },
      FORBIDDEN: { status: 403, error: "اجازه ندارید." },
    };

    const mapped = map[message] ?? {
      status: 500,
      error: "خطای سرور",
    };
    return NextResponse.json(
      { error: mapped.error },
      { status: mapped.status },
    );
  }
}
