import type { Metadata } from "next";
import { LegalPage, legalMetadata } from "@/components/legal/LegalPage";

type Props = { params: Promise<{ locale: string }> };

export function generateMetadata({ params }: Props): Promise<Metadata> {
  return legalMetadata(params, "privacy");
}

export default function PrivacyPage({ params }: Props) {
  return <LegalPage params={params} slug="privacy" />;
}
