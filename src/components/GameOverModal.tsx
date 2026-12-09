"use client";

import type { GameStatus, PlayerColor } from "@/lib/types";

type Props = {
  status: GameStatus;
  winner: PlayerColor | "draw" | null;
  yourColor: PlayerColor | null;
  moveCount: number;
  mode: "online" | "bot";
  onPlayAgain: () => void;
  onDismiss: () => void;
  onExit: () => void;
};

export function GameOverModal({
  status,
  winner,
  yourColor,
  moveCount,
  mode,
  onPlayAgain,
  onDismiss,
  onExit,
}: Props) {
  const isDraw = winner === "draw" || status === "stalemate" || status === "draw";
  const didYouWin = Boolean(!isDraw && yourColor && winner === yourColor);
  const didYouLose = Boolean(!isDraw && yourColor && winner && winner !== yourColor);

  let badge = "🤝";
  let title = "بازی مساوی شد";
  let subtitle = "تساوی طبق قواعد شطرنج کلاسیک";

  if (didYouWin) {
    badge = "👑";
    title =
      status === "resign"
        ? "پیروزی با تسلیم حریف!"
        : "تبریک! شما برنده شدید";
    subtitle =
      status === "checkmate"
        ? "کیش و مات زیبا — بازی را با اقتدار بردید."
        : mode === "bot"
          ? "بر هوش مصنوعی غلبه کردید."
          : "حریف تسلیم شد و پیروزی از آن شماست.";
  } else if (didYouLose) {
    badge = "♟️";
    title =
      status === "resign"
        ? "تسلیم شدید"
        : mode === "bot"
          ? "بات برنده شد"
          : "حریف برنده شد";
    subtitle =
      status === "checkmate"
        ? "کیش و مات! یک دست دیگر برای جبران بزنید."
        : "برای دست بعدی آماده‌اید؟";
  } else if (!isDraw && winner) {
    badge = "👑";
    title = winner === "w" ? "سفید برنده شد" : "سیاه برنده شد";
    subtitle =
      status === "checkmate" ? "پایان بازی با کیش و مات" : "پایان بازی با تسلیم";
  } else if (status === "stalemate") {
    title = "پات — مساوی!";
    subtitle = "هیچ حرکت مجازی باقی نمانده است.";
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 px-4 backdrop-blur-md">
      <div className="animate-modal-pop relative w-full max-w-md overflow-hidden rounded-2xl border border-[var(--line-strong)] bg-[linear-gradient(165deg,rgba(24,38,29,0.96),rgba(10,16,12,0.98))] p-7 text-center shadow-[0_30px_100px_rgba(0,0,0,0.65)]">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-transparent via-[var(--gold)] to-transparent" />

        <div
          className={`mx-auto flex h-20 w-20 items-center justify-center rounded-full border text-4xl shadow-inner ${
            didYouWin
              ? "border-[var(--gold)] bg-[rgba(223,192,125,0.16)] shadow-[0_0_40px_rgba(223,192,125,0.28)]"
              : isDraw
                ? "border-[var(--line-strong)] bg-[rgba(255,255,255,0.05)]"
                : "border-[rgba(232,160,160,0.35)] bg-[rgba(232,160,160,0.08)]"
          }`}
        >
          {badge}
        </div>

        <h2 className="mt-5 text-2xl font-bold text-[var(--gold)] sm:text-3xl">
          {title}
        </h2>
        <p className="mt-2 text-sm leading-7 text-[var(--muted)]">{subtitle}</p>

        <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-[rgba(0,0,0,0.25)] px-4 py-1.5 text-xs text-[var(--cream)]">
          <span>تعداد حرکات ثبت‌شده:</span>
          <span className="font-bold text-[var(--gold)]">{moveCount}</span>
        </div>

        <div className="mt-7 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onPlayAgain}
            className="w-full rounded-xl bg-[var(--gold)] px-4 py-3 text-sm font-bold text-[#181206] shadow-[0_8px_24px_rgba(223,192,125,0.24)] transition hover:bg-[var(--gold-strong)]"
          >
            شروع دست جدید
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onDismiss}
              className="rounded-xl border border-[var(--line)] bg-[rgba(255,255,255,0.03)] px-3 py-2.5 text-xs font-medium text-[var(--cream)] transition hover:border-[var(--gold)]"
            >
              مشاهده صفحه
            </button>
            <button
              type="button"
              onClick={onExit}
              className="rounded-xl border border-[var(--line)] bg-[rgba(255,255,255,0.03)] px-3 py-2.5 text-xs font-medium text-[var(--muted)] transition hover:border-[var(--gold)] hover:text-[var(--cream)]"
            >
              بازگشت به منو
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
