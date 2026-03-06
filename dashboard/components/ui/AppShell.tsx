import { ReactNode } from "react";

type AppShellProps = {
  children: ReactNode;
  maxWidthClass?: string;
};

export default function AppShell({ children, maxWidthClass = "max-w-[600px]" }: AppShellProps) {
  return (
    <div className="tq-page-bg min-h-screen px-4 pb-10 text-slate-100 sm:px-6">
      <main className={`mx-auto w-full pt-[60px] ${maxWidthClass}`}>{children}</main>
    </div>
  );
}
