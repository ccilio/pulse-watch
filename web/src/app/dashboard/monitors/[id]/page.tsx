"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { FormEvent, Suspense, useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  Bell,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  Save,
  Send,
  XCircle,
} from "lucide-react";
import { ApiError, apiFetch, formatDateTime } from "@/lib/api";
import type { MonitorItem } from "@/lib/types";
import { LatencyChart } from "@/components/LatencyChart";
import { UptimeBars } from "@/components/UptimeBars";

function MonitorDetailSkeleton() {
  return (
    <div className="space-y-4">
      <div className="h-24 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/60" />
      <div className="h-72 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/60" />
    </div>
  );
}

function MonitorDetailContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const monitorId = params.id;

  const [monitor, setMonitor] = useState<MonitorItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Configurações editáveis
  const [webhookUrl, setWebhookUrl] = useState("");
  const [intervalSeconds, setIntervalSeconds] = useState("60");
  const [isPublic, setIsPublic] = useState(true);

  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testingWebhook, setTestingWebhook] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const loadMonitor = useCallback(
    async (syncForm = false) => {
      try {
        const data = await apiFetch<{ monitor: MonitorItem }>(
          `/api/monitors/${monitorId}`
        );
        setMonitor(data.monitor);
        setError(null);

        if (syncForm) {
          setWebhookUrl(data.monitor.webhookUrl ?? "");
          setIntervalSeconds(String(data.monitor.intervalSeconds));
          setIsPublic(data.monitor.isPublic);
        }
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          router.replace("/login");
          return;
        }
        setError(
          err instanceof Error
            ? err.message
            : "Não foi possível carregar o monitor."
        );
      } finally {
        setLoading(false);
      }
    },
    [monitorId, router]
  );

  useEffect(() => {
    void loadMonitor(true);
    const interval = setInterval(() => {
      void loadMonitor(false);
    }, 15_000);
    return () => clearInterval(interval);
  }, [loadMonitor]);

  async function handleCheckNow() {
    setChecking(true);
    setFeedback(null);
    try {
      await apiFetch(`/api/monitors/${monitorId}/check`, { method: "POST" });
      await loadMonitor(false);
      setFeedback({ type: "success", text: "Checagem executada agora." });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Erro ao checar.",
      });
    } finally {
      setChecking(false);
    }
  }

  async function handleSaveSettings(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);

    try {
      await apiFetch(`/api/monitors/${monitorId}`, {
        method: "PATCH",
        body: JSON.stringify({
          webhookUrl: webhookUrl.trim() || null,
          intervalSeconds: Number(intervalSeconds),
          isPublic,
        }),
      });
      await loadMonitor(true);
      setFeedback({
        type: "success",
        text: "Configurações salvas com sucesso.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Não foi possível salvar as configurações.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleTestWebhook() {
    setTestingWebhook(true);
    setFeedback(null);

    try {
      await apiFetch(`/api/monitors/${monitorId}/test-webhook`, {
        method: "POST",
      });
      setFeedback({
        type: "success",
        text: "Alerta de teste enviado! Confira seu canal do Discord.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Falha ao enviar alerta de teste.",
      });
    } finally {
      setTestingWebhook(false);
    }
  }

  if (loading) {
    return <MonitorDetailSkeleton />;
  }

  if (error || !monitor) {
    return (
      <div className="space-y-4">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar para o Dashboard
        </Link>
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-rose-200">
          {error ?? "Monitor não encontrado."}
        </div>
      </div>
    );
  }

  const isUp = monitor.status === "UP";
  const isDown = monitor.status === "DOWN";

  return (
    <div className="space-y-6">
      <Link
        href="/dashboard"
        className="inline-flex items-center gap-1.5 text-sm text-slate-400 transition-colors hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" />
        Voltar para o Dashboard
      </Link>

      {/* Cabeçalho do monitor */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-6 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={`h-3 w-3 rounded-full ${
                isUp
                  ? "bg-emerald-400"
                  : isDown
                  ? "bg-rose-500"
                  : "bg-slate-500"
              }`}
            />
            <h1 className="text-2xl font-semibold text-white">
              {monitor.name}
            </h1>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                isUp
                  ? "bg-emerald-500/15 text-emerald-300"
                  : isDown
                  ? "bg-rose-500/15 text-rose-300"
                  : "bg-slate-800 text-slate-300"
              }`}
            >
              {isUp ? "Operacional" : isDown ? "Fora do ar" : monitor.status}
            </span>
          </div>

          <a
            href={monitor.url}
            target="_blank"
            rel="noreferrer"
            className="mt-1.5 inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-slate-200"
          >
            {monitor.url}
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>

        <button
          type="button"
          disabled={checking}
          onClick={handleCheckNow}
          className="inline-flex items-center gap-2 self-start rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 sm:self-center"
        >
          <RefreshCw className={`h-4 w-4 ${checking ? "animate-spin" : ""}`} />
          Checar agora
        </button>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
              : "border-rose-500/30 bg-rose-500/10 text-rose-300"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Métricas de 24h */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
          <span className="text-xs text-slate-400">Uptime (24h)</span>
          <p className="mt-1 font-mono text-2xl font-semibold text-white">
            {monitor.metrics.uptimePercentage !== null
              ? `${monitor.metrics.uptimePercentage}%`
              : "—"}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
          <span className="text-xs text-slate-400">Latência média</span>
          <p className="mt-1 font-mono text-2xl font-semibold text-white">
            {monitor.metrics.avgResponseTimeMs !== null
              ? `${monitor.metrics.avgResponseTimeMs}ms`
              : "—"}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
          <span className="text-xs text-slate-400">Checagens (24h)</span>
          <p className="mt-1 font-mono text-2xl font-semibold text-white">
            {monitor.metrics.totalChecks}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
          <span className="text-xs text-slate-400">Falhas (24h)</span>
          <p className="mt-1 font-mono text-2xl font-semibold text-rose-400">
            {monitor.metrics.failedChecks}
          </p>
        </div>
      </div>

      {/* Gráfico de Latência */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-white">
              Tempo de Resposta (ms)
            </h2>
            <p className="text-xs text-slate-400">
              Últimas 60 verificações registradas nas últimas 24h
            </p>
          </div>
          <span className="text-xs text-slate-500">
            Status esperado: HTTP {monitor.expectedStatus}
          </span>
        </div>

        <LatencyChart checks={monitor.checks} />

        <div className="mt-5">
          <UptimeBars checks={monitor.checks} slots={45} />
        </div>
      </section>

      {/* Alertas & Configurações */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
        <div className="flex items-center gap-2">
          <Bell className="h-4 w-4 text-emerald-400" />
          <h2 className="text-base font-semibold text-white">
            Alertas (Discord Webhook) &amp; Configurações
          </h2>
        </div>

        <form onSubmit={handleSaveSettings} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                URL do Webhook
              </label>
              <input
                type="url"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                placeholder="https://discord.com/api/webhooks/..."
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Intervalo de checagem
              </label>
              <select
                value={intervalSeconds}
                onChange={(e) => setIntervalSeconds(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white outline-none focus:border-emerald-500"
              >
                <option value="30">30 segundos</option>
                <option value="60">1 minuto</option>
                <option value="300">5 minutos</option>
                <option value="900">15 minutos</option>
              </select>
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-300">
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(e) => setIsPublic(e.target.checked)}
              className="h-4 w-4 rounded border-slate-700 accent-emerald-500"
            />
            Exibir na Página Pública de Status
          </label>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? "Salvando..." : "Salvar alterações"}
            </button>

            <button
              type="button"
              disabled={testingWebhook || !monitor.webhookUrl}
              onClick={handleTestWebhook}
              className="inline-flex items-center gap-2 rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-4 py-2 text-sm font-medium text-indigo-200 hover:bg-indigo-500/25 disabled:cursor-not-allowed disabled:opacity-40"
              title={
                monitor.webhookUrl
                  ? "Enviar mensagem de teste agora"
                  : "Salve uma URL de webhook primeiro"
              }
            >
              <Send className="h-4 w-4" />
              {testingWebhook ? "Enviando..." : "Testar Webhook"}
            </button>
          </div>
        </form>
      </section>

      {/* Incidentes e Histórico de Pings */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
          <h2 className="text-base font-semibold text-white">
            Histórico de Incidentes
          </h2>

          {monitor.incidents.length === 0 ? (
            <p className="mt-3 text-sm text-slate-400">
              Nenhum incidente registrado para este serviço.
            </p>
          ) : (
            <div className="mt-3 divide-y divide-slate-800">
              {monitor.incidents.map((incident) => (
                <div key={incident.id} className="py-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        incident.status === "OPEN"
                          ? "bg-rose-500/15 text-rose-300"
                          : "bg-emerald-500/15 text-emerald-300"
                      }`}
                    >
                      {incident.status === "OPEN" ? "Em aberto" : "Resolvido"}
                    </span>
                    <span className="text-xs text-slate-400">
                      {formatDateTime(incident.startedAt)}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-300">{incident.cause}</p>
                  {incident.resolvedAt && (
                    <p className="mt-0.5 text-xs text-slate-500">
                      Normalizado em {formatDateTime(incident.resolvedAt)}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
          <h2 className="text-base font-semibold text-white">
            Últimas Checagens
          </h2>

          {monitor.checks.length === 0 ? (
            <p className="mt-3 text-sm text-slate-400">
              Nenhuma checagem realizada ainda.
            </p>
          ) : (
            <div className="mt-3 max-h-80 divide-y divide-slate-800 overflow-y-auto pr-1">
              {monitor.checks.slice(0, 20).map((check) => (
                <div
                  key={check.id}
                  className="flex items-center justify-between gap-2 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-2">
                    {check.isUp ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <XCircle className="h-4 w-4 text-rose-400" />
                    )}
                    <span className="font-mono text-slate-200">
                      {check.statusCode ? `HTTP ${check.statusCode}` : "ERR"}
                    </span>
                    <span className="text-slate-400">
                      {formatDateTime(check.checkedAt)}
                    </span>
                  </div>
                  <span className="font-mono font-medium text-slate-300">
                    {check.responseTimeMs}ms
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default function MonitorDetailPage() {
  return (
    <Suspense fallback={<MonitorDetailSkeleton />}>
      <MonitorDetailContent />
    </Suspense>
  );
}
