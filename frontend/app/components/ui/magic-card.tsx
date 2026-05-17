"use client";

import { HTMLAttributes, MouseEvent, ReactNode, useRef } from "react";

type Props = HTMLAttributes<HTMLDivElement> & {
  children: ReactNode;
};

/**
 * MagicCard — spotlight gradient that follows the cursor.
 * Pure CSS via custom properties, no framer-motion required.
 */
export function MagicCard({ children, className = "", ...rest }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  function onMove(e: MouseEvent<HTMLDivElement>) {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--mouse-x", `${e.clientX - rect.left}px`);
    el.style.setProperty("--mouse-y", `${e.clientY - rect.top}px`);
  }

  return (
    <div
      ref={ref}
      onMouseMove={onMove}
      className={`magic-card ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}
