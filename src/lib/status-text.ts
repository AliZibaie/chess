import type { PublicGameState } from "./types";

export function getStatusText(state: PublicGameState): string {
  if (!state.playersReady) {
    if (state.yourColor === "w") {
      return "شما سفید هستید. منتظر ورود حریف...";
    }
    if (state.yourColor === "b") {
      return "شما سیاه هستید. منتظر ورود حریف...";
    }
    return "میز پر است. فقط تماشا می‌کنید.";
  }

  switch (state.status) {
    case "checkmate":
      return state.winner === "w"
        ? "کیش و مات! سفید برنده شد."
        : "کیش و مات! سیاه برنده شد.";
    case "stalemate":
      return "پات — بازی مساوی شد.";
    case "draw":
      return "تساوی طبق قواعد شطرنج.";
    case "resign":
      return state.winner === "w"
        ? "سیاه تسلیم شد. سفید برنده است."
        : "سفید تسلیم شد. سیاه برنده است.";
    default:
      break;
  }

  if (state.inCheck) {
    return state.turn === "w" ? "کیش به شاه سفید" : "کیش به شاه سیاه";
  }

  if (state.yourColor === state.turn) {
    return "نوبت شماست";
  }

  return state.turn === "w" ? "نوبت سفید" : "نوبت سیاه";
}

export function colorLabel(color: "w" | "b" | null): string {
  if (color === "w") return "سفید";
  if (color === "b") return "سیاه";
  return "تماشاگر";
}
