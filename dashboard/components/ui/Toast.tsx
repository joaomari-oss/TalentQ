import { ReactNode } from "react";

type ToastTone = "error" | "info" | "success";

type ToastProps = {
  message: ReactNode;
  tone?: ToastTone;
  onClose?: () => void;
};

const toneStyles: Record<ToastTone, string> = {
  error: "border-rose-400/45 bg-rose-950/70 text-rose-100",
  info: "border-slate-500/60 bg-slate-900/85 text-slate-100",
  success: "border-emerald-400/45 bg-emerald-950/70 text-emerald-100",
};

export default function Toast({ message, tone = "info", onClose }: ToastProps) {
  return (
    <div
      role="status"
      className={`fixed right-4 top-4 z-50 w-[min(92vw,420px)] rounded-xl border px-4 py-3 shadow-[0_14px_40px_rgba(2,6,23,0.5)] backdrop-blur-sm tq-toast-in ${toneStyles[tone]}`}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm leading-relaxed">{message}</p>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-white/20 px-2 py-1 text-xs text-white/90 hover:bg-white/10"
          >
            Fechar
          </button>
        )}
      </div>
    </div>
  );
}
