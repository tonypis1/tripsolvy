import {
  ArrowDown,
  ArrowRight,
  Camera,
  CircleAlert,
  Gauge,
} from "lucide-react";
import { ExampleTag } from "@/components/mocks/ExampleTag";

export type CheckVerdictText = {
  example: string;
  exampleTag: string;
  menuTitle: string;
  items: { name: string; price: string }[];
  verdictLabel: string;
  verdictTitle: string;
  verdictRange: string;
  verdictHidden: string;
  confidence: string;
  disclaimer: string;
};

// Mock of Check: a photographed menu (drawn in HTML) and the traffic-light
// verdict it returns. Invented example content, tagged "Example" (D33).
export function CheckVerdictMock({ text }: { text: CheckVerdictText }) {
  return (
    <div
      data-ui=""
      className="grid items-center gap-4 sm:grid-cols-[1fr_auto_1.25fr]"
    >
      <span className="sr-only">{text.example}</span>
      <div className="rounded-[20px] bg-[#f6efe2] p-5 text-[#2a2216] shadow-[0_16px_40px_rgb(0_0_0/0.35)]">
        <p className="flex items-center justify-between text-xs font-semibold tracking-wide text-[#5c4a2e]">
          {text.menuTitle}
          <Camera aria-hidden="true" className="size-4" />
        </p>
        <ul className="mt-4 flex flex-col gap-3 font-serif text-base">
          {text.items.map((item) => (
            <li
              key={item.name}
              className="flex justify-between gap-3 border-b border-dashed border-[#cdbb9a] pb-1.5"
            >
              <span>{item.name}</span>
              <span className="font-semibold">{item.price}</span>
            </li>
          ))}
        </ul>
      </div>
      <span aria-hidden="true" className="text-accent mx-auto">
        <ArrowDown className="size-6 sm:hidden" />
        <ArrowRight className="hidden size-6 sm:block" />
      </span>
      <div className="bg-surface-2 rounded-[20px] p-6">
        <div className="flex items-center justify-between gap-2">
          <p className="text-muted text-xs font-semibold">
            {text.verdictLabel}
          </p>
          <ExampleTag label={text.exampleTag} tone="surface" />
        </div>
        <div className="mt-2 flex items-center gap-3">
          <span aria-hidden="true" className="flex gap-1.5">
            <span className="bg-danger/25 size-3.5 rounded-full" />
            <span className="bg-warning size-3.5 rounded-full shadow-[0_0_0_4px_rgb(255_194_75/0.2)]" />
            <span className="bg-accent-2/25 size-3.5 rounded-full" />
          </span>
          <p className="font-heading text-xl font-extrabold">
            {text.verdictTitle}
          </p>
        </div>
        <p className="mt-4">{text.verdictRange}</p>
        <p className="text-muted mt-3 flex gap-2">
          <CircleAlert
            aria-hidden="true"
            className="text-warning mt-0.5 size-4 shrink-0"
          />
          {text.verdictHidden}
        </p>
        <p className="mt-3 flex items-center gap-2 text-xs font-semibold">
          <Gauge aria-hidden="true" className="text-accent-2 size-4" />
          {text.confidence}
        </p>
        <p className="text-muted mt-2 text-xs">{text.disclaimer}</p>
      </div>
    </div>
  );
}
