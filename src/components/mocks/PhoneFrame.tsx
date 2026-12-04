import type { ReactNode } from "react";

// A plain phone outline for HTML/CSS mocks of the app screens. Straight, never
// rotated. The frame clips its screen; the parent may clip the frame itself.
export function PhoneFrame({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      data-ui=""
      className={`border-surface-2 bg-bg w-[288px] rounded-[44px] border-[10px] shadow-[0_24px_60px_rgb(0_0_0/0.45)] ${className}`}
    >
      <div className="flex flex-col gap-3 overflow-hidden rounded-[34px] px-4 pt-5 pb-6">
        <div
          aria-hidden="true"
          className="bg-surface-2 mx-auto h-1.5 w-16 rounded-full"
        />
        {children}
      </div>
    </div>
  );
}
