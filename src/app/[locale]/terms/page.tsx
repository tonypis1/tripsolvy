import type { Metadata } from "next";
import { LegalPage, legalMetadata } from "@/components/legal/LegalPage";

type Props = { params: Promise<{ locale: string }> };

export function generateMetadata({ params }: Props): Promise<Metadata> {
  return legalMetadata(params, "terms");
}

export default function TermsPage({ params }: Props) {
  return <LegalPage params={params} slug="terms" />;
}
