import Link from "next/link";
import type { ComponentPropsWithoutRef } from "react";

type Variant = "primary" | "secondary";

const base =
  "focus-visible:outline-accent inline-flex min-h-11 items-center justify-center rounded-full px-5 py-2 text-sm font-semibold transition-[color,background-color,filter,translate,scale] duration-150 focus-visible:outline-2 motion-safe:hover:-translate-y-px motion-safe:active:translate-y-px motion-safe:active:scale-[.985] focus-visible:outline-offset-2";

const variants: Record<Variant, string> = {
  primary: "bg-accent text-on-accent hover:brightness-110",
  secondary: "bg-surface-2 text-text hover:bg-surface border border-current/20",
};

type ButtonProps =
  | (ComponentPropsWithoutRef<"button"> & { variant?: Variant; href?: never })
  | (Omit<ComponentPropsWithoutRef<typeof Link>, "href"> & {
      variant?: Variant;
      href: string;
    });

export function Button({ variant = "primary", ...props }: ButtonProps) {
  if ("href" in props && props.href !== undefined) {
    const { className = "", ...rest } = props;
    return (
      <Link className={`${base} ${variants[variant]} ${className}`} {...rest} />
    );
  }
  const { className = "", type = "button", ...rest } = props;
  return (
    <button
      type={type}
      className={`${base} ${variants[variant]} ${className}`}
      {...rest}
    />
  );
}
