/** Small "Beta" pill shown in the app bar. */
export function BetaBadge({ label }: { label: string }) {
  return (
    <span className="border-accent-2 text-accent-2 inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-wide uppercase">
      {label}
    </span>
  );
}
