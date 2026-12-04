import { Clock, Footprints, Sparkles } from "lucide-react";
import { ExampleTag } from "@/components/mocks/ExampleTag";

export type NowCardContent = {
  name: string;
  why: string;
  walk: string;
  openUntil: string;
  price: string;
  planB: string;
};

export type NowCardLabels = {
  example: string;
  exampleTag: string;
  nowLabel: string;
  planB: string;
  go: string;
  spin: string;
};

// Mock of the Now proposal card with invented example content. A visible
// "Example" chip (D33) and a visually-hidden label say so; the card is
// straight and keeps the aqua offset shadow from the Notturno mockup.
export function NowCard({
  content,
  labels,
  size = "md",
}: {
  content: NowCardContent;
  labels: NowCardLabels;
  size?: "sm" | "md";
}) {
  const small = size === "sm";
  return (
    <div
      data-now-card=""
      data-ui=""
      className={`bg-surface text-text rounded-[20px] shadow-[6px_6px_0_0_var(--accent-2)] ${small ? "p-4" : "p-6"}`}
    >
      <span className="sr-only">{labels.example}</span>
      <div className="flex items-center justify-between gap-2">
        <p className="text-accent-2 flex items-center gap-1.5 text-xs font-semibold">
          <Sparkles aria-hidden="true" className="size-3.5" />
          {labels.nowLabel}
        </p>
        <ExampleTag label={labels.exampleTag} />
      </div>
      <p
        className={`font-heading mt-2 font-extrabold ${small ? "text-xl" : "text-2xl lg:text-[28px]"}`}
      >
        {content.name}
      </p>
      <p
        className={`text-muted mt-1 ${small ? "text-xs" : "text-sm lg:text-base"}`}
      >
        {content.why}
      </p>
      <ul
        className={`mt-3 flex flex-wrap gap-x-3 gap-y-1 font-medium ${small ? "text-xs" : "text-sm"}`}
      >
        <li className="flex items-center gap-1">
          <Footprints aria-hidden="true" className="text-accent size-3.5" />
          {content.walk}
        </li>
        <li className="flex items-center gap-1">
          <Clock aria-hidden="true" className="text-accent size-3.5" />
          {content.openUntil}
        </li>
        <li>{content.price}</li>
      </ul>
      <div
        className={`border-surface-2 mt-3 flex items-center justify-between gap-2 border-t pt-3 ${small ? "text-xs" : "text-sm"}`}
      >
        <p className="text-muted min-w-0">
          <span className="text-text font-semibold">{labels.planB}:</span>{" "}
          {content.planB}
        </p>
      </div>
      <div aria-hidden="true" className="mt-3 flex gap-2">
        <span
          className={`bg-accent text-on-accent flex-1 rounded-full text-center font-semibold ${small ? "py-1.5 text-xs" : "py-2 text-sm"}`}
        >
          {labels.go}
        </span>
        <span
          className={`bg-surface-2 flex-1 rounded-full text-center font-semibold ${small ? "py-1.5 text-xs" : "py-2 text-sm"}`}
        >
          {labels.spin}
        </span>
      </div>
    </div>
  );
}
