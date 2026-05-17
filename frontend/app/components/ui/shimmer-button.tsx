"use client";

import { ButtonHTMLAttributes, ReactNode } from "react";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  children: ReactNode;
};

/**
 * ShimmerButton — conic-gradient halo rotates around a solid pill.
 * Disabled state drops the shimmer.
 */
export function ShimmerButton({ children, className = "", disabled, ...rest }: Props) {
  return (
    <button
      disabled={disabled}
      className={`relative inline-flex items-center justify-center rounded-full px-6 py-3 text-sm font-medium text-white transition-all
        ${disabled ? "bg-neutral-300 cursor-not-allowed" : "shimmer-btn hover:scale-[1.02] active:scale-95"}
        ${className}`}
      {...rest}
    >
      <span className="relative z-10">{children}</span>
    </button>
  );
}
