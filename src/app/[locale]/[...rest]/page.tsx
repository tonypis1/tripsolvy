import { notFound } from "next/navigation";

// Unmatched paths inside a locale must render [locale]/not-found.tsx
// (inside the locale layout) rather than the framework default 404.
export default function CatchAllPage() {
  notFound();
}
