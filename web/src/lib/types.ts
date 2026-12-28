export type MonitorStatus = "PENDING" | "UP" | "DOWN" | "PAUSED";
export type IncidentStatus = "OPEN" | "RESOLVED";
export type OverallSystemStatus = "OPERATIONAL" | "DEGRADED" | "MAJOR_OUTAGE";

export interface User {
  id: string;
  name: string;
  email: string;
  createdAt?: string;
}

export interface MonitorMetrics {
  uptimePercentage: number | null;
  avgResponseTimeMs: number | null;
  totalChecks: number;
  failedChecks: number;
}

export interface CheckRecord {
  id: string;
  monitorId?: string;
  isUp: boolean;
  statusCode: number | null;
  responseTimeMs: number;
  errorMessage?: string | null;
  checkedAt: string;
}

export interface IncidentRecord {
  id: string;
  monitorId?: string;
  status: IncidentStatus;
  cause: string;
  startedAt: string;
  resolvedAt: string | null;
  monitor?: {
    id: string;
    name: string;
    url: string;
  };
}

export interface MonitorItem {
  id: string;
  name: string;
  url: string;
  intervalSeconds: number;
  timeoutMs: number;
  expectedStatus: number;
  active: boolean;
  isPublic: boolean;
  status: MonitorStatus;
  webhookUrl: string | null;
  lastCheckedAt: string | null;
  createdAt: string;
  metrics: MonitorMetrics;
  checks: CheckRecord[];
  incidents: IncidentRecord[];
}

export interface PublicStatusMonitor {
  id: string;
  name: string;
  url: string;
  status: MonitorStatus;
  intervalSeconds: number;
  lastCheckedAt: string | null;
  metrics: MonitorMetrics;
  recentChecks: CheckRecord[];
}

export interface PublicStatusResponse {
  overallStatus: OverallSystemStatus;
  generatedAt: string;
  summary: {
    totalMonitors: number;
    upMonitors: number;
    downMonitors: number;
    overallUptime24h: number | null;
  };
  monitors: PublicStatusMonitor[];
  recentIncidents: IncidentRecord[];
}
