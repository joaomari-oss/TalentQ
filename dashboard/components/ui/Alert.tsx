import { ReactNode } from "react";

type AlertTone = "error" | "info" | "success";

type AlertProps = {
  tone?: AlertTone;
  children: ReactNode;
  className?: string;
};

const toneMap: Record<AlertTone, string> = {
  error: "border-rose-400/40 bg-rose-900/20 text-rose-200",
  info: "border-slate-500/40 bg-slate-900/40 text-[#E2E8F0]",
  success: "border-emerald-500/40 bg-emerald-900/20 text-emerald-200",
};

export default function Alert({ tone = "info", children, className = "" }: AlertProps) {
  return (
    <p className={`rounded-xl border px-4 py-3 text-sm ${toneMap[tone]} ${className}`}>{children}</p>
  );
}
