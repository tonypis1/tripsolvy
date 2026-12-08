import { notFound } from "next/navigation";
import { serverEnv } from "@/env/server";

/** The closed-beta app (and its sign-in pages) answer 404 until BETA_APP_ENABLED is "true". */
export function assertAppEnabled(): void {
  if (serverEnv.BETA_APP_ENABLED !== "true") notFound();
}
