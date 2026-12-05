import type { ReactNode, Ref } from "react";
import { Container } from "@/components/ui/Container";

export const WAITLIST_PAGE_TITLE_ID = "waitlist-page-title";

// Frame of the confirm and unsubscribe pages: one calm, text-led screen.
export function WaitlistPage({ children }: { children: ReactNode }) {
  return (
    <section
      aria-labelledby={WAITLIST_PAGE_TITLE_ID}
      className="bg-bg flex min-h-[calc(100svh-61px)] items-start py-16 lg:py-28"
    >
      <Container>
        <div className="max-w-[40rem]">{children}</div>
      </Container>
    </section>
  );
}

export function WaitlistPageTitle({
  children,
  ref,
}: {
  children: ReactNode;
  ref?: Ref<HTMLHeadingElement>;
}) {
  return (
    <h1
      ref={ref}
      id={WAITLIST_PAGE_TITLE_ID}
      tabIndex={-1}
      className="font-heading text-[40px] leading-[1.05] font-extrabold tracking-tight text-balance outline-none lg:text-[56px]"
    >
      {children}
    </h1>
  );
}

export function WaitlistPageBody({ children }: { children: ReactNode }) {
  return (
    <p className="text-muted mt-5 max-w-[46ch] text-lg leading-relaxed">
      {children}
    </p>
  );
}

/** Suspense fallback while the token is checked (status 200 is already sent). */
export function WaitlistPageLoading({ label }: { label: string }) {
  return (
    <p role="status" className="text-muted text-lg">
      {label}
    </p>
  );
}
