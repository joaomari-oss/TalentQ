import Link from "next/link";
import { ReactNode } from "react";

type ButtonProps = {
  children: ReactNode;
  className?: string;
};

type ActionButtonProps = ButtonProps & {
  type?: "button" | "submit";
  onClick?: () => void | Promise<void>;
  disabled?: boolean;
};

type LinkButtonProps = ButtonProps & {
  href: string;
};

const baseClassName =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-slate-600 bg-[#0F172A] px-4 py-2 text-sm font-medium text-[#E2E8F0] transition duration-300 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-70";

export function ActionButton({
  children,
  className = "",
  type = "button",
  onClick,
  disabled = false,
}: ActionButtonProps) {
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={`${baseClassName} ${className}`}>
      {children}
    </button>
  );
}

export function LinkButton({ href, children, className = "" }: LinkButtonProps) {
  return (
    <Link href={href} className={`${baseClassName} ${className}`}>
      {children}
    </Link>
  );
}
