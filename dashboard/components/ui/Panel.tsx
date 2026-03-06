import { ReactNode } from "react";

type PanelProps = {
  children: ReactNode;
  className?: string;
};

export default function Panel({ children, className = "" }: PanelProps) {
  return (
    <div className={`rounded-2xl border border-slate-700/80 bg-slate-900/35 p-5 backdrop-blur-sm ${className}`}>
      {children}
    </div>
  );
}
