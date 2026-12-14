import { brand } from "@/config/brand";

/**
 * "Send feedback" in the app menu (Task 23): opens the visitor's own mail app with the
 * subject filled in. Nothing is sent by the app, and nothing is tracked.
 */
export function FeedbackLink({
  label,
  subject,
  className,
}: {
  label: string;
  subject: string;
  className?: string;
}) {
  const href = `mailto:${brand.supportEmail}?subject=${encodeURIComponent(subject)}`;
  return (
    <a href={href} className={className}>
      {label}
    </a>
  );
}
