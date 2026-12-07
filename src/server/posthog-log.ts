import "server-only";
import { SeverityNumber } from "@opentelemetry/api-logs";
import { loggerProvider } from "@/instrumentation";

const logger = loggerProvider?.getLogger("tripsolvy.posthog");

type LogAttributes = Record<string, string | number | boolean>;

// This dedicated logger intentionally exports only the outcome records added here.
export async function emitPostHogLog(
  event: string,
  severityNumber: SeverityNumber,
  attributes: LogAttributes,
): Promise<void> {
  if (!logger) return;
  logger.emit({
    body: event,
    severityNumber,
    attributes: { event, ...attributes },
  });
  await loggerProvider?.forceFlush().catch(() => {});
}
