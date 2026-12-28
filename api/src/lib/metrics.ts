import type { MonitorStatus } from "../../generated/prisma/client";

export interface CheckMetricInput {
  isUp: boolean;
  responseTimeMs: number;
}

export interface MonitorMetrics {
  uptimePercentage: number | null;
  avgResponseTimeMs: number | null;
  totalChecks: number;
  failedChecks: number;
}

export type OverallSystemStatus =
  | "OPERATIONAL"
  | "DEGRADED"
  | "MAJOR_OUTAGE";

export function calculateMonitorMetrics(
  checks: CheckMetricInput[]
): MonitorMetrics {
  const totalChecks = checks.length;

  if (totalChecks === 0) {
    return {
      uptimePercentage: null,
      avgResponseTimeMs: null,
      totalChecks: 0,
      failedChecks: 0,
    };
  }

  let upChecks = 0;
  let totalResponseTime = 0;

  for (const check of checks) {
    if (check.isUp) upChecks += 1;
    totalResponseTime += check.responseTimeMs;
  }

  const failedChecks = totalChecks - upChecks;
  const uptimePercentage = Number(((upChecks / totalChecks) * 100).toFixed(2));
  const avgResponseTimeMs = Math.round(totalResponseTime / totalChecks);

  return {
    uptimePercentage,
    avgResponseTimeMs,
    totalChecks,
    failedChecks,
  };
}

export function calculateOverallStatus(
  statuses: MonitorStatus[]
): OverallSystemStatus {
  const activeStatuses = statuses.filter((status) => status !== "PAUSED");
  if (activeStatuses.length === 0) return "OPERATIONAL";

  const downCount = activeStatuses.filter((status) => status === "DOWN").length;

  if (downCount === 0) return "OPERATIONAL";
  if (downCount === activeStatuses.length) return "MAJOR_OUTAGE";
  return "DEGRADED";
}

export function formatDuration(startedAt: Date, endedAt: Date): string {
  const diffSeconds = Math.max(
    0,
    Math.floor((endedAt.getTime() - startedAt.getTime()) / 1000)
  );

  if (diffSeconds < 60) {
    return `${diffSeconds}s`;
  }

  const hours = Math.floor(diffSeconds / 3600);
  const minutes = Math.floor((diffSeconds % 3600) / 60);
  const seconds = diffSeconds % 60;

  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }

  return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`;
}
