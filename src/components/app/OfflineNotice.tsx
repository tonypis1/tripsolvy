"use client";

/**
 * The explanation shown next to an AI button while the device is offline. The button
 * itself is marked `aria-disabled` by its form (the submit handler also refuses).
 */
export function OfflineNotice({ id, text }: { id: string; text: string }) {
  return (
    <p
      id={id}
      role="status"
      className="border-warning w-full rounded-xl border-2 p-3 text-sm font-semibold"
    >
      {text}
    </p>
  );
}
