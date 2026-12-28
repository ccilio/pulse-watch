"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useCallback, useEffect, useState } from "react";
import {
  Activity,
  Bell,
  ExternalLink,
  Eye,
  EyeOff,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { ApiError, apiFetch, formatDateTime } from "@/lib/api";
import type { MonitorItem } from "@/lib/types";
import { UptimeBars } from "@/components/UptimeBars";

export default function DashboardPage() {
  const router = useRouter();
  const [monitors, setMonitors] = useState<MonitorItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Formulário de criação
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [intervalSeconds, setIntervalSeconds] = useState("60");
  const [timeoutMs, setTimeoutMs] = useState("5000");
  const [expectedStatus, setExpectedStatus] = useState("200");
  const [webhookUrl, setWebhookUrl] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const loadMonitors = useCallback(async () => {
    try {
      const data = await apiFetch<{ monitors: MonitorItem[] }>("/api/monitors");
      setMonitors(data.monitors);
      setError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível carregar os monitores."
      );
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void loadMonitors();
    const interval = setInterval(() => {
      void loadMonitors();
    }, 20_000);
    return () => clearInterval(interval);
  }, [loadMonitors]);

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    setCreating(true);

    try {
      await apiFetch("/api/monitors", {
        method: "POST",
        body: JSON.stringify({
          name,
          url,
          intervalSeconds: Number(intervalSeconds),
          timeoutMs: Number(timeoutMs),
          expectedStatus: Number(expectedStatus),
          webhookUrl: webhookUrl.trim() || null,
          isPublic,
        }),
      });

      setName("");
      setUrl("");
      setIntervalSeconds("60");
      setTimeoutMs("5000");
      setExpectedStatus("200");
      setWebhookUrl("");
      setIsPublic(true);
      setShowForm(false);

      // Aguarda um instante para a checagem inicial concluir e recarrega
      setTimeout(() => {
        void loadMonitors();
      }, 600);
      await loadMonitors();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Erro ao criar monitor."
      );
    } finally {
      setCreating(false);
    }
  }

  async function handleCheckNow(id: string) {
    setBusyId(id);
    try {
      await apiFetch(`/api/monitors/${id}/check`, { method: "POST" });
      await loadMonitors();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao checar monitor.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleActive(monitor: MonitorItem) {
    setBusyId(monitor.id);
    try {
      await apiFetch(`/api/monitors/${monitor.id}`, {
        method: "PATCH",
        body: JSON.stringify({ active: !monitor.active }),
      });
      await loadMonitors();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao atualizar monitor."
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(monitor: MonitorItem) {
    const confirmed = window.confirm(
      `Remover o monitor "${monitor.name}" e todo o histórico de checagens?`
    );
    if (!confirmed) return;

    setBusyId(monitor.id);
    try {
      await apiFetch(`/api/monitors/${monitor.id}`, { method: "DELETE" });
      setMonitors((prev) => prev.filter((item) => item.id !== monitor.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao remover monitor.");
    } finally {
      setBusyId(null);
    }
  }

  const upCount = monitors.filter((m) => m.status === "UP").length;
  const downCount = monitors.filter((m) => m.status === "DOWN").length;
  const pausedCount = monitors.filter((m) => !m.active).length;

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-24 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/60" />
        <div className="h-44 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/60" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Dashboard de Monitores
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Cadastre endpoints, acompanhe latência e configure alertas via
            Discord.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((prev) => !prev)}
          className="inline-flex items-center gap-2 self-start rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-emerald-400 sm:self-center"
        >
          {showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          {showForm ? "Fechar formulário" : "Novo Monitor"}
        </button>
      </div>

      {/* Cards de resumo */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
          <span className="text-xs text-slate-400">Total</span>
          <p className="mt-1 text-2xl font-semibold text-white">
            {monitors.length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
          <span className="text-xs text-slate-400">Online</span>
          <p className="mt-1 text-2xl font-semibold text-emerald-400">
            {upCount}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
          <span className="text-xs text-slate-400">Fora do ar</span>
          <p className="mt-1 text-2xl font-semibold text-rose-400">
            {downCount}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
          <span className="text-xs text-slate-400">Pausados</span>
          <p className="mt-1 text-2xl font-semibold text-slate-300">
            {pausedCount}
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {error}
        </div>
      )}

      {/* Formulário de novo monitor */}
      {showForm && (
        <form
          onSubmit={handleCreate}
          className="space-y-4 rounded-2xl border border-emerald-500/30 bg-slate-900/70 p-6"
        >
          <h2 className="text-base font-semibold text-white">
            Adicionar novo serviço para monitorar
          </h2>

          {formError && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-300">
              {formError}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Nome do serviço
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: BarberSchedule App"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                URL para monitorar
              </label>
              <input
                type="url"
                required
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://api.seusite.com/health"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Intervalo (segundos)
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

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Timeout (ms)
              </label>
              <input
                type="number"
                min={1000}
                max={30000}
                step={500}
                value={timeoutMs}
                onChange={(e) => setTimeoutMs(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Status HTTP esperado
              </label>
              <input
                type="number"
                min={100}
                max={599}
                value={expectedStatus}
                onChange={(e) => setExpectedStatus(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Webhook de alerta (Discord ou URL genérica — opcional)
            </label>
            <input
              type="url"
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              placeholder="https://discord.com/api/webhooks/..."
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white outline-none focus:border-emerald-500"
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-300">
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(e) => setIsPublic(e.target.checked)}
              className="h-4 w-4 rounded border-slate-700 accent-emerald-500"
            />
            Exibir este serviço na Página Pública de Status
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={creating}
              className="rounded-lg bg-emerald-500 px-5 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              {creating ? "Salvando..." : "Salvar Monitor"}
            </button>
          </div>
        </form>
      )}

      {/* Lista de monitores */}
      {monitors.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-10 text-center">
          <Activity className="mx-auto h-8 w-8 text-slate-600" />
          <p className="mt-3 text-base font-medium text-white">
            Nenhum monitor cadastrado ainda
          </p>
          <p className="mt-1 text-sm text-slate-400">
            Clique em &quot;Novo Monitor&quot; para começar a vigiar um site ou
            API.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {monitors.map((monitor) => {
            const isUp = monitor.status === "UP";
            const isDown = monitor.status === "DOWN";
            const isPaused = !monitor.active || monitor.status === "PAUSED";
            const isBusy = busyId === monitor.id;

            return (
              <div
                key={monitor.id}
                className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5 transition-colors hover:border-slate-700"
              >
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${
                          isPaused
                            ? "bg-slate-500"
                            : isUp
                            ? "bg-emerald-400"
                            : isDown
                            ? "bg-rose-500"
                            : "bg-amber-400"
                        }`}
                      />
                      <Link
                        href={`/dashboard/monitors/${monitor.id}`}
                        className="text-base font-semibold text-white hover:text-emerald-400"
                      >
                        {monitor.name}
                      </Link>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          isPaused
                            ? "bg-slate-800 text-slate-300"
                            : isUp
                            ? "bg-emerald-500/15 text-emerald-300"
                            : isDown
                            ? "bg-rose-500/15 text-rose-300"
                            : "bg-amber-500/15 text-amber-300"
                        }`}
                      >
                        {isPaused
                          ? "Pausado"
                          : isUp
                          ? "Operacional"
                          : isDown
                          ? "Fora do ar"
                          : "Pendente"}
                      </span>
                      {monitor.webhookUrl && (
                        <span
                          className="inline-flex items-center gap-1 rounded-full bg-indigo-500/15 px-2 py-0.5 text-[11px] text-indigo-300"
                          title="Alerta por webhook ativo"
                        >
                          <Bell className="h-3 w-3" />
                          Alerta
                        </span>
                      )}
                      <span
                        className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2 py-0.5 text-[11px] text-slate-400"
                        title={
                          monitor.isPublic
                            ? "Visível na Status Page pública"
                            : "Privado (apenas no dashboard)"
                        }
                      >
                        {monitor.isPublic ? (
                          <Eye className="h-3 w-3" />
                        ) : (
                          <EyeOff className="h-3 w-3" />
                        )}
                        {monitor.isPublic ? "Público" : "Privado"}
                      </span>
                    </div>

                    <a
                      href={monitor.url}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-flex items-center gap-1 break-all text-xs text-slate-400 hover:text-slate-200"
                    >
                      {monitor.url}
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  </div>

                  {/* Ações rápidas */}
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/dashboard/monitors/${monitor.id}`}
                      className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-emerald-500/50 hover:text-emerald-300"
                    >
                      Ver gráficos
                    </Link>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleCheckNow(monitor.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-50"
                      title="Checar agora"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${isBusy ? "animate-spin" : ""}`}
                      />
                      Checar
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleToggleActive(monitor)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-50"
                      title={monitor.active ? "Pausar monitor" : "Retomar monitor"}
                    >
                      {monitor.active ? (
                        <Pause className="h-3.5 w-3.5" />
                      ) : (
                        <Play className="h-3.5 w-3.5" />
                      )}
                      {monitor.active ? "Pausar" : "Retomar"}
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDelete(monitor)}
                      className="inline-flex items-center rounded-lg border border-slate-800 p-1.5 text-slate-400 hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300 disabled:opacity-50"
                      title="Excluir monitor"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Barrinhas + métricas */}
                <div className="mt-4">
                  <UptimeBars checks={monitor.checks} slots={30} />
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                    <div className="flex items-center gap-4">
                      <span>
                        Uptime 24h:{" "}
                        <strong className="font-mono text-white">
                          {monitor.metrics.uptimePercentage !== null
                            ? `${monitor.metrics.uptimePercentage}%`
                            : "—"}
                        </strong>
                      </span>
                      <span>
                        Latência:{" "}
                        <strong className="font-mono text-white">
                          {monitor.metrics.avgResponseTimeMs !== null
                            ? `${monitor.metrics.avgResponseTimeMs}ms`
                            : "—"}
                        </strong>
                      </span>
                      <span>
                        Intervalo:{" "}
                        <strong className="text-slate-200">
                          {monitor.intervalSeconds}s
                        </strong>
                      </span>
                    </div>
                    <span>Última: {formatDateTime(monitor.lastCheckedAt)}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
