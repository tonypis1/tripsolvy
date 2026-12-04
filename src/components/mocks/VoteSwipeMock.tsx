import { Heart, Users, X } from "lucide-react";
import { ExampleTag } from "@/components/mocks/ExampleTag";

export type VoteSwipeText = {
  example: string;
  exampleTag: string;
  progress: string;
  title: string;
  meta: string;
  match: string;
  no: string;
  yes: string;
};

// Mock of a Vote swipe screen: a straight card stack (offset, never rotated),
// the group match line and the two answers. Invented example content, tagged
// "Example" (D33).
export function VoteSwipeMock({ text }: { text: VoteSwipeText }) {
  return (
    <div className="flex flex-col gap-3">
      <span className="sr-only">{text.example}</span>
      <div className="flex items-center justify-between text-xs font-semibold">
        <span className="text-muted">{text.progress}</span>
        <span className="text-accent-2 flex items-center gap-1">
          <Users aria-hidden="true" className="size-3.5" />
          {text.match}
        </span>
      </div>
      <div className="relative pb-3">
        <div
          aria-hidden="true"
          className="bg-surface-2 absolute inset-x-4 bottom-0 h-8 rounded-[20px]"
        />
        <div className="bg-surface relative rounded-[20px] p-4">
          <div className="flex items-start justify-between gap-2">
            <p className="font-heading text-lg font-extrabold">{text.title}</p>
            <ExampleTag label={text.exampleTag} />
          </div>
          <p className="text-muted text-xs">{text.meta}</p>
        </div>
      </div>
      <div aria-hidden="true" className="flex justify-center gap-6 pt-1">
        <span className="bg-surface-2 flex size-12 items-center justify-center rounded-full">
          <X className="text-danger size-5" />
        </span>
        <span className="bg-accent text-on-accent flex size-12 items-center justify-center rounded-full">
          <Heart className="size-5" />
        </span>
      </div>
      <p className="sr-only">
        {text.no} / {text.yes}
      </p>
    </div>
  );
}
