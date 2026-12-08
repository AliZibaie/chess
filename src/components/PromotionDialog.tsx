"use client";

type Props = {
  color: "w" | "b";
  onSelect: (piece: "q" | "r" | "b" | "n") => void;
  onCancel: () => void;
};

const OPTIONS: Array<{ piece: "q" | "r" | "b" | "n"; label: string; white: string; black: string }> = [
  { piece: "q", label: "وزیر", white: "♕", black: "♛" },
  { piece: "r", label: "رخ", white: "♖", black: "♜" },
  { piece: "b", label: "فیل", white: "♗", black: "♝" },
  { piece: "n", label: "اسب", white: "♘", black: "♞" },
];

export function PromotionDialog({ color, onSelect, onCancel }: Props) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 px-4 backdrop-blur-sm">
      <div className="w-full max-w-sm border border-[var(--line)] bg-[var(--panel)] p-6 shadow-2xl">
        <h2 className="font-[family-name:var(--font-display)] text-2xl text-[var(--gold)]">
          ترفیع سرباز
        </h2>
        <p className="mt-2 text-sm text-[var(--muted)]">
          مهره مورد نظر برای تبدیل سرباز را انتخاب کنید.
        </p>
        <div className="mt-6 grid grid-cols-4 gap-3">
          {OPTIONS.map((option) => (
            <button
              key={option.piece}
              type="button"
              onClick={() => onSelect(option.piece)}
              className="flex flex-col items-center gap-2 border border-[var(--line)] bg-[rgba(255,255,255,0.03)] py-3 transition hover:border-[var(--gold)] hover:bg-[rgba(212,175,106,0.08)]"
              aria-label={option.label}
            >
              <span className="text-3xl leading-none">
                {color === "w" ? option.white : option.black}
              </span>
              <span className="text-xs text-[var(--muted)]">{option.label}</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="mt-5 w-full border border-[var(--line)] px-4 py-2 text-sm text-[var(--muted)] transition hover:border-[var(--gold)] hover:text-[var(--cream)]"
        >
          انصراف
        </button>
      </div>
    </div>
  );
}
