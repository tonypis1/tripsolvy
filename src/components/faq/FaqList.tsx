import { Minus, Plus } from "lucide-react";

export type FaqItem = { id: string; question: string; answer: string };

// Native <details>/<summary>: opens and closes without JavaScript and is
// keyboard-operable by default. The plus/minus swap avoids a rotating icon.
// The circle reacts to keyboard focus on the summary (group/summary) the same
// way it reacts to hover.
export function FaqList({ items }: { items: readonly FaqItem[] }) {
  return (
    <div className="border-surface-2 border-t">
      {items.map((item) => (
        <details
          key={item.id}
          id={`faq-${item.id}`}
          className="group border-surface-2 border-b"
        >
          <summary className="group/summary font-heading focus-visible:outline-accent hover:text-accent flex min-h-11 cursor-pointer list-none items-center justify-between gap-6 py-4 text-lg font-bold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 lg:text-xl [&::-webkit-details-marker]:hidden">
            <span>{item.question}</span>
            <span
              aria-hidden="true"
              className="bg-surface-2 group-hover:bg-accent group-hover:text-on-accent group-focus-visible/summary:bg-accent group-focus-visible/summary:text-on-accent grid size-9 shrink-0 place-items-center rounded-full transition-colors duration-150"
            >
              <Plus className="size-4 group-open:hidden" />
              <Minus className="hidden size-4 group-open:block" />
            </span>
          </summary>
          <p className="text-muted max-w-[60ch] pr-14 pb-6 leading-relaxed lg:text-lg">
            {item.answer}
          </p>
        </details>
      ))}
    </div>
  );
}
