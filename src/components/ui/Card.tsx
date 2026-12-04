import type { ComponentPropsWithoutRef } from "react";

type CardProps = ComponentPropsWithoutRef<"div"> & {
  // Lifts 2 px on hover; no movement under prefers-reduced-motion.
  interactive?: boolean;
};

export function Card({
  interactive = false,
  className = "",
  ...props
}: CardProps) {
  const motion = interactive
    ? "transition-transform motion-safe:hover:-translate-y-0.5"
    : "";
  return (
    <div
      className={`bg-surface rounded-round p-6 ${motion} ${className}`}
      {...props}
    />
  );
}
