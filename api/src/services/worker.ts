import type { FastifyBaseLogger } from "fastify";
import { prisma } from "../lib/prisma";
import { checkMonitor } from "./checker";

const TICK_INTERVAL_MS = 10_000; // Verifica a fila a cada 10 segundos

let timer: NodeJS.Timeout | null = null;
const inFlight = new Set<string>();

async function runDueChecks(logger: FastifyBaseLogger) {
  try {
    const activeMonitors = await prisma.monitor.findMany({
      where: { active: true },
    });

    const now = Date.now();

    const dueMonitors = activeMonitors.filter((monitor) => {
      if (inFlight.has(monitor.id)) return false;
      if (!monitor.lastCheckedAt) return true;

      const elapsedMs = now - monitor.lastCheckedAt.getTime();
      return elapsedMs >= monitor.intervalSeconds * 1000;
    });

    if (dueMonitors.length === 0) return;

    await Promise.allSettled(
      dueMonitors.map(async (monitor) => {
        inFlight.add(monitor.id);
        try {
          const result = await checkMonitor(monitor);
          logger.info(
            {
              monitor: monitor.name,
              url: monitor.url,
              status: result.isUp ? "UP" : "DOWN",
              httpStatus: result.statusCode,
              responseTimeMs: result.responseTimeMs,
              incidentEvent: result.incidentEvent,
            },
            "[Worker] Checagem concluída"
          );
        } catch (error) {
          logger.error(
            { err: error, monitorId: monitor.id },
            "[Worker] Erro ao checar monitor"
          );
        } finally {
          inFlight.delete(monitor.id);
        }
      })
    );
  } catch (error) {
    logger.error({ err: error }, "[Worker] Erro ao consultar monitores ativos");
  }
}

export function startMonitorWorker(logger: FastifyBaseLogger) {
  if (timer) return;

  logger.info(
    `[Worker] Iniciado (verificando fila a cada ${TICK_INTERVAL_MS / 1000}s)`
  );

  // Roda uma vez logo ao iniciar e depois continuamente
  void runDueChecks(logger);
  timer = setInterval(() => {
    void runDueChecks(logger);
  }, TICK_INTERVAL_MS);
}

export function stopMonitorWorker() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
