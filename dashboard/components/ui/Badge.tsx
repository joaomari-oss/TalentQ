import { ReactNode } from "react";

type BadgeTone = "neutral" | "success" | "warning";

type BadgeProps = {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
};

const toneClasses: Record<BadgeTone, string> = {
  neutral: "bg-slate-700/50 text-slate-100 border border-slate-600/70",
  success: "bg-emerald-500/15 text-emerald-200 border border-emerald-400/40",
  warning: "bg-amber-500/15 text-amber-200 border border-amber-400/40",
};

export default function Badge({ children, tone = "neutral", className = "" }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium tracking-[0.01em] ${toneClasses[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
