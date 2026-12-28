import type { FastifyInstance } from "fastify";
import { prisma } from "../lib/prisma";
import {
  calculateMonitorMetrics,
  calculateOverallStatus,
} from "../lib/metrics";

export async function statusRoutes(app: FastifyInstance) {
  app.get("/api/status", async (_request, reply) => {
    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const [monitors, recentIncidents] = await Promise.all([
      prisma.monitor.findMany({
        where: {
          active: true,
          isPublic: true,
        },
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          url: true,
          status: true,
          intervalSeconds: true,
          lastCheckedAt: true,
          checks: {
            where: { checkedAt: { gte: since24h } },
            orderBy: { checkedAt: "desc" },
            select: {
              id: true,
              isUp: true,
              statusCode: true,
              responseTimeMs: true,
              checkedAt: true,
            },
          },
        },
      }),
      prisma.incident.findMany({
        where: {
          monitor: {
            active: true,
            isPublic: true,
          },
        },
        orderBy: { startedAt: "desc" },
        take: 10,
        select: {
          id: true,
          status: true,
          cause: true,
          startedAt: true,
          resolvedAt: true,
          monitor: {
            select: {
              id: true,
              name: true,
              url: true,
            },
          },
        },
      }),
    ]);

    const enrichedMonitors = monitors.map((monitor) => ({
      id: monitor.id,
      name: monitor.name,
      url: monitor.url,
      status: monitor.status,
      intervalSeconds: monitor.intervalSeconds,
      lastCheckedAt: monitor.lastCheckedAt,
      metrics: calculateMonitorMetrics(monitor.checks),
      recentChecks: monitor.checks.slice(0, 30).reverse(),
    }));

    const overallStatus = calculateOverallStatus(
      enrichedMonitors.map((m) => m.status)
    );

    const uptimes = enrichedMonitors
      .map((m) => m.metrics.uptimePercentage)
      .filter((value): value is number => value !== null);

    const overallUptime24h =
      uptimes.length > 0
        ? Number(
            (
              uptimes.reduce((sum, value) => sum + value, 0) / uptimes.length
            ).toFixed(2)
          )
        : null;

    return reply.send({
      overallStatus,
      generatedAt: new Date().toISOString(),
      summary: {
        totalMonitors: enrichedMonitors.length,
        upMonitors: enrichedMonitors.filter((m) => m.status === "UP").length,
        downMonitors: enrichedMonitors.filter((m) => m.status === "DOWN")
          .length,
        overallUptime24h,
      },
      monitors: enrichedMonitors,
      recentIncidents,
    });
  });
}
