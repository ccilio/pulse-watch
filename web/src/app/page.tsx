"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { apiFetch, formatDateTime } from "@/lib/api";
import type {
  OverallSystemStatus,
  PublicStatusResponse,
} from "@/lib/types";
import { UptimeBars } from "@/components/UptimeBars";

const OVERALL_CONFIG: Record<
  OverallSystemStatus,
  {
    title: string;
    subtitle: string;
    wrapperClass: string;
    icon: typeof CheckCircle2;
  }
> = {
  OPERATIONAL: {
    title: "Todos os sistemas operacionais",
    subtitle: "Nenhum incidente ativo detectado nos serviços monitorados.",
    wrapperClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
    icon: CheckCircle2,
  },
  DEGRADED: {
    title: "Degradação parcial de serviços",
    subtitle: "Um ou mais serviços estão fora do ar neste momento.",
    wrapperClass: "border-amber-500/30 bg-amber-500/10 text-amber-300",
    icon: AlertTriangle,
  },
  MAJOR_OUTAGE: {
    title: "Indisponibilidade geral",
    subtitle: "Todos os serviços públicos monitorados estão fora do ar.",
    wrapperClass: "border-rose-500/30 bg-rose-500/10 text-rose-300",
    icon: XCircle,
  },
};

export default function StatusPage() {
  const [data, setData] = useState<PublicStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadStatus = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    try {
      const response = await apiFetch<PublicStatusResponse>("/api/status");
      setData(response);
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível carregar o status dos serviços."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
    const interval = setInterval(() => {
      void loadStatus();
    }, 30_000);
    return () => clearInterval(interval);
  }, [loadStatus]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-28 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/60" />
        <div className="h-44 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/60" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-rose-200">
        <h1 className="text-lg font-semibold">Erro ao conectar com a API</h1>
        <p className="mt-1 text-sm text-rose-300/90">
          {error ?? "Verifique se a API Fastify está rodando na porta 3333."}
        </p>
        <button
          type="button"
          onClick={() => loadStatus(true)}
          className="mt-4 rounded-lg bg-rose-500 px-4 py-2 text-sm font-medium text-white hover:bg-rose-400"
        >
          Tentar novamente
        </button>
      </div>
    );
  }

  const banner = OVERALL_CONFIG[data.overallStatus];
  const BannerIcon = banner.icon;

  return (
    <div className="space-y-8">
      {/* Banner de Status Geral */}
      <section className={`rounded-2xl border p-6 ${banner.wrapperClass}`}>
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3.5">
            <BannerIcon className="mt-0.5 h-7 w-7 shrink-0" />
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-white">
                {banner.title}
              </h1>
              <p className="mt-1 text-sm opacity-90">{banner.subtitle}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => loadStatus(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-2 self-start rounded-lg border border-white/15 bg-slate-950/40 px-3.5 py-2 text-xs font-medium text-slate-100 transition-colors hover:bg-slate-950/70 disabled:opacity-50 sm:self-center"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
            />
            Atualizar
          </button>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 border-t border-white/10 pt-4 text-xs sm:grid-cols-4">
          <div>
            <span className="text-slate-400">Serviços monitorados</span>
            <p className="mt-0.5 text-base font-semibold text-white">
              {data.summary.totalMonitors}
            </p>
          </div>
          <div>
            <span className="text-slate-400">Online agora</span>
            <p className="mt-0.5 text-base font-semibold text-emerald-400">
              {data.summary.upMonitors}
            </p>
          </div>
          <div>
            <span className="text-slate-400">Fora do ar</span>
            <p className="mt-0.5 text-base font-semibold text-rose-400">
              {data.summary.downMonitors}
            </p>
          </div>
          <div>
            <span className="text-slate-400">Uptime médio (24h)</span>
            <p className="mt-0.5 text-base font-semibold text-white">
              {data.summary.overallUptime24h !== null
                ? `${data.summary.overallUptime24h}%`
                : "—"}
            </p>
          </div>
        </div>
      </section>

      {/* Lista de Serviços Monitorados */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">
            Serviços Monitorados
          </h2>
          <span className="flex items-center gap-1.5 text-xs text-slate-400">
            <Clock className="h-3.5 w-3.5" />
            Atualizado em {formatDateTime(data.generatedAt)}
          </span>
        </div>

        {data.monitors.length === 0 ? (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-8 text-center text-sm text-slate-400">
            Nenhum serviço público monitorado no momento.
          </div>
        ) : (
          <div className="space-y-3">
            {data.monitors.map((monitor) => {
              const isUp = monitor.status === "UP";
              const isDown = monitor.status === "DOWN";

              return (
                <div
                  key={monitor.id}
                  className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`h-2.5 w-2.5 rounded-full ${
                            isUp
                              ? "bg-emerald-400"
                              : isDown
                              ? "bg-rose-500"
                              : "bg-slate-500"
                          }`}
                        />
                        <h3 className="font-semibold text-white">
                          {monitor.name}
                        </h3>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            isUp
                              ? "bg-emerald-500/15 text-emerald-300"
                              : isDown
                              ? "bg-rose-500/15 text-rose-300"
                              : "bg-slate-800 text-slate-300"
                          }`}
                        >
                          {isUp
                            ? "Operacional"
                            : isDown
                            ? "Fora do ar"
                            : "Pendente"}
                        </span>
                      </div>

                      <a
                        href={monitor.url}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200"
                      >
                        {monitor.url}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>

                    <div className="flex items-center gap-5 text-right text-xs">
                      <div>
                        <span className="text-slate-400">Uptime 24h</span>
                        <p className="font-mono text-sm font-semibold text-white">
                          {monitor.metrics.uptimePercentage !== null
                            ? `${monitor.metrics.uptimePercentage}%`
                            : "—"}
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-400">Latência média</span>
                        <p className="font-mono text-sm font-semibold text-white">
                          {monitor.metrics.avgResponseTimeMs !== null
                            ? `${monitor.metrics.avgResponseTimeMs}ms`
                            : "—"}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4">
                    <UptimeBars checks={monitor.recentChecks} slots={30} />
                    <div className="mt-1.5 flex justify-between text-[11px] text-slate-500">
                      <span>Últimas 30 checagens</span>
                      <span>
                        Intervalo: {monitor.intervalSeconds}s • Última:{" "}
                        {formatDateTime(monitor.lastCheckedAt)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Histórico Recente de Incidentes */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-white">
          Incidentes Recentes
        </h2>

        {data.recentIncidents.length === 0 ? (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-6 text-sm text-slate-400">
            Nenhum incidente registrado nas últimas verificações.
          </div>
        ) : (
          <div className="divide-y divide-slate-800 rounded-2xl border border-slate-800 bg-slate-900/50">
            {data.recentIncidents.map((incident) => (
              <div
                key={incident.id}
                className="flex flex-col justify-between gap-2 p-4 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        incident.status === "OPEN"
                          ? "bg-rose-500/15 text-rose-300"
                          : "bg-emerald-500/15 text-emerald-300"
                      }`}
                    >
                      {incident.status === "OPEN" ? "Em aberto" : "Resolvido"}
                    </span>
                    <span className="font-medium text-white">
                      {incident.monitor?.name ?? "Serviço"}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-300">{incident.cause}</p>
                </div>

                <div className="text-xs text-slate-400 sm:text-right">
                  <p>Início: {formatDateTime(incident.startedAt)}</p>
                  {incident.resolvedAt && (
                    <p>Resolvido: {formatDateTime(incident.resolvedAt)}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
