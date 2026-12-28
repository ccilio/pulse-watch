"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { CheckRecord } from "@/lib/types";
import { formatDateTime } from "@/lib/api";

interface LatencyChartProps {
  checks: CheckRecord[];
}

interface ChartPoint {
  time: string;
  fullTime: string;
  ms: number;
  isUp: boolean;
  statusCode: number | null;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: ChartPoint }>;
}

function LatencyTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;

  const point = payload[0].payload;

  return (
    <div className="rounded-lg border border-slate-700 bg-slate-950/95 px-3 py-2 text-xs shadow-xl">
      <p className="font-medium text-slate-200">{point.fullTime}</p>
      <p className="mt-1 font-mono text-sm font-semibold text-emerald-400">
        {point.ms} ms
      </p>
      <p className={point.isUp ? "text-emerald-300" : "text-rose-400"}>
        {point.isUp ? "Online" : "Fora do ar"} •{" "}
        {point.statusCode ? `HTTP ${point.statusCode}` : "Sem resposta"}
      </p>
    </div>
  );
}

export function LatencyChart({ checks }: LatencyChartProps) {
  const data: ChartPoint[] = [...checks]
    .sort(
      (a, b) =>
        new Date(a.checkedAt).getTime() - new Date(b.checkedAt).getTime()
    )
    .slice(-60)
    .map((check) => {
      const date = new Date(check.checkedAt);
      const time = date.toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });

      return {
        time,
        fullTime: formatDateTime(check.checkedAt),
        ms: check.responseTimeMs,
        isUp: check.isUp,
        statusCode: check.statusCode,
      };
    });

  if (data.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-slate-800 text-sm text-slate-400">
        Aguardando checagens para montar o gráfico de latência.
      </div>
    );
  }

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={data}
          margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
        >
          <defs>
            <linearGradient id="latencyFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
              <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid
            strokeDasharray="3 3"
            stroke="#1e293b"
            vertical={false}
          />
          <XAxis
            dataKey="time"
            stroke="#64748b"
            fontSize={11}
            tickLine={false}
            axisLine={false}
            minTickGap={28}
          />
          <YAxis
            stroke="#64748b"
            fontSize={11}
            tickLine={false}
            axisLine={false}
            unit="ms"
          />
          <Tooltip content={<LatencyTooltip />} />
          <Area
            type="monotone"
            dataKey="ms"
            stroke="#10b981"
            strokeWidth={2}
            fill="url(#latencyFill)"
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
