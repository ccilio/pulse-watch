import type { Monitor } from "../../generated/prisma/client";
import { prisma } from "../lib/prisma";
import { sendWebhookAlert } from "./notifier";

export type IncidentEvent = "OPENED" | "RESOLVED" | null;

interface IncidentOutcome {
  event: IncidentEvent;
  startedAt: Date | null;
}

export interface CheckExecutionResult {
  isUp: boolean;
  statusCode: number | null;
  responseTimeMs: number;
  errorMessage: string | null;
  incidentEvent: IncidentEvent;
  alertSent: boolean;
}

export async function checkMonitor(
  monitor: Monitor
): Promise<CheckExecutionResult> {
  const startedAt = performance.now();

  let isUp = false;
  let statusCode: number | null = null;
  let errorMessage: string | null = null;

  try {
    const response = await fetch(monitor.url, {
      method: "GET",
      redirect: "follow",
      signal: AbortSignal.timeout(monitor.timeoutMs),
      headers: {
        "User-Agent": "PulseWatch-Monitor/1.0",
      },
    });

    statusCode = response.status;
    isUp = statusCode === monitor.expectedStatus;

    if (!isUp) {
      errorMessage = `Status HTTP ${statusCode} (esperado ${monitor.expectedStatus})`;
    }
  } catch (error) {
    isUp = false;

    if (
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError")
    ) {
      errorMessage = `Timeout excedido (${monitor.timeoutMs}ms)`;
    } else if (error instanceof Error) {
      errorMessage = error.message;
    } else {
      errorMessage = "Falha desconhecida ao acessar a URL";
    }
  }

  const responseTimeMs = Math.max(1, Math.round(performance.now() - startedAt));
  const checkedAt = new Date();

  const incidentOutcome = await prisma.$transaction(
    async (tx): Promise<IncidentOutcome> => {
      await tx.check.create({
        data: {
          monitorId: monitor.id,
          isUp,
          statusCode,
          responseTimeMs,
          errorMessage,
          checkedAt,
        },
      });

      await tx.monitor.update({
        where: { id: monitor.id },
        data: {
          status: isUp ? "UP" : "DOWN",
          lastCheckedAt: checkedAt,
        },
      });

      const openIncident = await tx.incident.findFirst({
        where: {
          monitorId: monitor.id,
          status: "OPEN",
        },
      });

      if (!isUp && !openIncident) {
        await tx.incident.create({
          data: {
            monitorId: monitor.id,
            status: "OPEN",
            cause: errorMessage ?? "Serviço indisponível",
            startedAt: checkedAt,
          },
        });
        return { event: "OPENED", startedAt: checkedAt };
      }

      if (isUp && openIncident) {
        await tx.incident.update({
          where: { id: openIncident.id },
          data: {
            status: "RESOLVED",
            resolvedAt: checkedAt,
          },
        });
        return { event: "RESOLVED", startedAt: openIncident.startedAt };
      }

      return { event: null, startedAt: null };
    }
  );

  let alertSent = false;

  if (incidentOutcome.event && monitor.webhookUrl) {
    const delivery = await sendWebhookAlert({
      webhookUrl: monitor.webhookUrl,
      event: incidentOutcome.event,
      monitorName: monitor.name,
      monitorUrl: monitor.url,
      cause: errorMessage,
      statusCode,
      responseTimeMs,
      startedAt: incidentOutcome.startedAt,
      occurredAt: checkedAt,
    });
    alertSent = delivery.delivered;
  }

  return {
    isUp,
    statusCode,
    responseTimeMs,
    errorMessage,
    incidentEvent: incidentOutcome.event,
    alertSent,
  };
}
