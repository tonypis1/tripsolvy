import type { ComponentPropsWithoutRef } from "react";

// 16 px gutters on mobile (24 px from 640 px), at most 1200 px wide. The
// gutters are margins, so the box edges are the content lines. The `wrap`
// class has no styles: it is a hook for the design-taste-frontend checker,
// which measures the content edges on it.
export function Container({
  className = "",
  ...props
}: ComponentPropsWithoutRef<"div">) {
  return (
    <div
      className={`wrap mx-auto w-[calc(100%-2rem)] max-w-[1200px] sm:w-[calc(100%-3rem)] ${className}`}
      {...props}
    />
  );
}
