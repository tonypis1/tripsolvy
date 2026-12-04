import type { ComponentPropsWithoutRef } from "react";

// 16 px gutters on mobile, 1200 px max width.
export function Container({
  className = "",
  ...props
}: ComponentPropsWithoutRef<"div">) {
  return (
    <div
      className={`mx-auto w-full max-w-[1200px] px-4 sm:px-6 ${className}`}
      {...props}
    />
  );
}
