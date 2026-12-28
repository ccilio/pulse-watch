import { formatDuration } from "../lib/metrics";

export type AlertEventType = "OPENED" | "RESOLVED" | "TEST";

export interface WebhookAlertPayload {
  webhookUrl: string;
  event: AlertEventType;
  monitorName: string;
  monitorUrl: string;
  cause?: string | null;
  statusCode?: number | null;
  responseTimeMs?: number;
  startedAt?: Date | null;
  occurredAt: Date;
}

const DISCORD_WEBHOOK_REGEX =
  /^https:\/\/(canary\.|ptb\.)?discord(app)?\.com\/api\/webhooks\//i;

function buildDiscordPayload(payload: WebhookAlertPayload) {
  const {
    event,
    monitorName,
    monitorUrl,
    cause,
    statusCode,
    responseTimeMs,
    startedAt,
    occurredAt,
  } = payload;

  if (event === "OPENED") {
    return {
      username: "PulseWatch",
      embeds: [
        {
          title: `🔴 Serviço fora do ar: ${monitorName}`,
          color: 0xef4444,
          fields: [
            { name: "URL", value: monitorUrl, inline: false },
            {
              name: "Motivo",
              value: cause ?? "Serviço indisponível",
              inline: false,
            },
            {
              name: "Status HTTP",
              value: statusCode ? String(statusCode) : "Sem resposta",
              inline: true,
            },
            {
              name: "Latência",
              value: responseTimeMs ? `${responseTimeMs}ms` : "-",
              inline: true,
            },
          ],
          timestamp: occurredAt.toISOString(),
          footer: { text: "PulseWatch • Alerta de Incidente" },
        },
      ],
    };
  }

  if (event === "RESOLVED") {
    const downtime =
      startedAt ? formatDuration(startedAt, occurredAt) : "Indisponível";

    return {
      username: "PulseWatch",
      embeds: [
        {
          title: `🟢 Serviço normalizado: ${monitorName}`,
          color: 0x22c55e,
          fields: [
            { name: "URL", value: monitorUrl, inline: false },
            { name: "Tempo fora do ar", value: downtime, inline: true },
            {
              name: "Latência atual",
              value: responseTimeMs ? `${responseTimeMs}ms` : "-",
              inline: true,
            },
          ],
          timestamp: occurredAt.toISOString(),
          footer: { text: "PulseWatch • Incidente Resolvido" },
        },
      ],
    };
  }

  return {
    username: "PulseWatch",
    embeds: [
      {
        title: `🔵 Webhook configurado: ${monitorName}`,
        description:
          "Este canal receberá alertas automáticos sempre que o serviço cair ou voltar ao ar.",
        color: 0x3b82f6,
        fields: [{ name: "URL monitorada", value: monitorUrl, inline: false }],
        timestamp: occurredAt.toISOString(),
        footer: { text: "PulseWatch • Mensagem de Teste" },
      },
    ],
  };
}

export async function sendWebhookAlert(
  payload: WebhookAlertPayload
): Promise<{ delivered: boolean; statusCode: number | null; error?: string }> {
  const isDiscord = DISCORD_WEBHOOK_REGEX.test(payload.webhookUrl);

  const body = isDiscord
    ? buildDiscordPayload(payload)
    : {
        event: payload.event,
        monitor: {
          name: payload.monitorName,
          url: payload.monitorUrl,
        },
        cause: payload.cause ?? null,
        statusCode: payload.statusCode ?? null,
        responseTimeMs: payload.responseTimeMs ?? null,
        downtime:
          payload.event === "RESOLVED" && payload.startedAt
            ? formatDuration(payload.startedAt, payload.occurredAt)
            : null,
        timestamp: payload.occurredAt.toISOString(),
      };

  try {
    const response = await fetch(payload.webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "PulseWatch-Notifier/1.0",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      return {
        delivered: false,
        statusCode: response.status,
        error: `Webhook retornou HTTP ${response.status}`,
      };
    }

    return { delivered: true, statusCode: response.status };
  } catch (error) {
    return {
      delivered: false,
      statusCode: null,
      error:
        error instanceof Error
          ? error.message
          : "Erro desconhecido ao enviar webhook",
    };
  }
}
