// D33: the visible "Example" chip on every mock that shows invented places.
// Quiet tokens: muted text on surface-2 (or on surface where the parent is
// already surface-2); both pairs are AA in light and dark (contrast test).
// Hidden from screen readers because each mock already carries a fuller
// visually-hidden label.
export function ExampleTag({
  label,
  tone = "surface-2",
}: {
  label: string;
  tone?: "surface-2" | "surface";
}) {
  return (
    <span
      data-example-tag=""
      aria-hidden="true"
      className={`${tone === "surface" ? "bg-surface" : "bg-surface-2"} text-muted inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] leading-4 font-semibold tracking-wide`}
    >
      {label}
    </span>
  );
}
