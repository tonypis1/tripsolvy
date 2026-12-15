import Image from "next/image";
import type { CSSProperties, ReactNode } from "react";
import { Container } from "@/components/ui/Container";
import { PHOTO_CREDITS, type CityPhotoId } from "@/config/photo-credits";

// One landing section = one screen on desktop (two with screens={2}), its h2
// first and top-aligned. Grounds alternate between bg and surface.
export function LandingSection({
  id,
  ground = "bg",
  screens = 1,
  phoneScreens = 1,
  children,
}: {
  id: string;
  ground?: "bg" | "surface";
  screens?: 1 | 2;
  // Screens on a phone (under 640px), where stacked content grows.
  phoneScreens?: 1 | 2;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      style={{ "--h": screens, "--hm": phoneScreens } as CSSProperties}
      className={`landing-section ${ground === "surface" ? "bg-surface" : "bg-bg"}`}
    >
      <Container>{children}</Container>
    </section>
  );
}

export function SectionTitle({
  id,
  children,
}: {
  id: string;
  children: ReactNode;
}) {
  return (
    <h2
      id={`${id}-title`}
      className="font-heading text-[32px] leading-[1.05] font-extrabold tracking-tight text-balance lg:text-[48px]"
    >
      {children}
    </h2>
  );
}

export function SectionLead({ children }: { children: ReactNode }) {
  return (
    <p className="text-muted mt-4 max-w-[46ch] text-base leading-relaxed lg:text-lg">
      {children}
    </p>
  );
}

// A licensed city photograph filling its (positioned) parent. Non-CC0 photos
// (see PHOTO_CREDITS) need an on-page credit wherever they are used: the
// footer credits render on the home page only (HomeOnly), so outside the
// landing use only CC0 photos or add the credits to that page.
//
// `sizes` is the width the photo is drawn at before `object-cover` crops it: the
// larger of the box width and box height x the photo's aspect ratio.
export function CityPhoto({
  id,
  alt,
  sizes,
  preload = false,
  className = "",
}: {
  id: CityPhotoId;
  alt: string;
  sizes: string;
  preload?: boolean;
  className?: string;
}) {
  const photo = PHOTO_CREDITS[id];
  return (
    <Image
      src={photo.src}
      alt={alt}
      fill
      sizes={sizes}
      preload={preload}
      // A preloaded photo is the largest element of the first screen: fetch it before
      // the scripts and the other images.
      fetchPriority={preload ? "high" : undefined}
      className={`object-cover ${className}`}
    />
  );
}
