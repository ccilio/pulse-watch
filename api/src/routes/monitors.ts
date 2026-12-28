import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { calculateMonitorMetrics } from "../lib/metrics";
import { authenticate } from "../middlewares/authenticate";
import { checkMonitor } from "../services/checker";
import { sendWebhookAlert } from "../services/notifier";

const httpUrlSchema = z
  .string()
  .trim()
  .url("Informe uma URL válida (ex: https://seusite.com).")
  .refine(
    (value) => value.startsWith("http://") || value.startsWith("https://"),
    "A URL deve começar com http:// ou https://"
  );

const optionalWebhookSchema = z
  .union([httpUrlSchema, z.literal(""), z.null()])
  .optional()
  .transform((value) => (value ? value : null));

const createMonitorSchema = z.object({
  name: z.string().trim().min(2, "Informe um nome com pelo menos 2 caracteres."),
  url: httpUrlSchema,
  intervalSeconds: z.coerce
    .number()
    .int()
    .min(30, "O intervalo mínimo é de 30 segundos.")
    .max(3600, "O intervalo máximo é de 3600 segundos (1 hora).")
    .default(60),
  timeoutMs: z.coerce
    .number()
    .int()
    .min(1000, "O timeout mínimo é de 1000ms.")
    .max(30000, "O timeout máximo é de 30000ms.")
    .default(5000),
  expectedStatus: z.coerce.number().int().min(100).max(599).default(200),
  isPublic: z.boolean().default(true),
  webhookUrl: optionalWebhookSchema,
});

const updateMonitorSchema = z.object({
  name: z.string().trim().min(2).optional(),
  url: httpUrlSchema.optional(),
  intervalSeconds: z.coerce.number().int().min(30).max(3600).optional(),
  timeoutMs: z.coerce.number().int().min(1000).max(30000).optional(),
  expectedStatus: z.coerce.number().int().min(100).max(599).optional(),
  active: z.boolean().optional(),
  isPublic: z.boolean().optional(),
  webhookUrl: optionalWebhookSchema,
});

export async function monitorRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  // Listar monitores do usuário com métricas de 24h
  app.get("/api/monitors", async (request, reply) => {
    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const monitors = await prisma.monitor.findMany({
      where: { userId: request.user.sub },
      orderBy: { createdAt: "desc" },
      include: {
        checks: {
          where: { checkedAt: { gte: since24h } },
          orderBy: { checkedAt: "desc" },
        },
        incidents: {
          where: { status: "OPEN" },
          take: 1,
        },
      },
    });

    const enriched = monitors.map((monitor) => ({
      ...monitor,
      metrics: calculateMonitorMetrics(monitor.checks),
      checks: monitor.checks.slice(0, 30),
    }));

    return reply.send({ monitors: enriched });
  });

  // Criar novo monitor
  app.post("/api/monitors", async (request, reply) => {
    const parsed = createMonitorSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: parsed.error.issues[0]?.message ?? "Dados inválidos.",
      });
    }

    const monitor = await prisma.monitor.create({
      data: {
        ...parsed.data,
        userId: request.user.sub,
      },
    });

    void checkMonitor(monitor).catch((error) => {
      request.log.error(
        { err: error, monitorId: monitor.id },
        "Erro na checagem inicial do monitor"
      );
    });

    return reply.status(201).send({ monitor });
  });

  // Detalhes de um monitor (métricas 24h + histórico para gráficos + incidentes)
  app.get<{ Params: { id: string } }>(
    "/api/monitors/:id",
    async (request, reply) => {
      const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

      const monitor = await prisma.monitor.findFirst({
        where: {
          id: request.params.id,
          userId: request.user.sub,
        },
        include: {
          checks: {
            where: { checkedAt: { gte: since24h } },
            orderBy: { checkedAt: "desc" },
            take: 200,
          },
          incidents: {
            orderBy: { startedAt: "desc" },
            take: 20,
          },
        },
      });

      if (!monitor) {
        return reply.status(404).send({ error: "Monitor não encontrado." });
      }

      const metrics = calculateMonitorMetrics(monitor.checks);

      return reply.send({
        monitor: {
          ...monitor,
          metrics,
        },
      });
    }
  );

  // Atualizar ou pausar/retomar monitor
  app.patch<{ Params: { id: string } }>(
    "/api/monitors/:id",
    async (request, reply) => {
      const parsed = updateMonitorSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: parsed.error.issues[0]?.message ?? "Dados inválidos.",
        });
      }

      const existing = await prisma.monitor.findFirst({
        where: {
          id: request.params.id,
          userId: request.user.sub,
        },
      });

      if (!existing) {
        return reply.status(404).send({ error: "Monitor não encontrado." });
      }

      let nextStatus = existing.status;
      if (parsed.data.active === false) {
        nextStatus = "PAUSED";
      } else if (parsed.data.active === true && existing.status === "PAUSED") {
        nextStatus = "PENDING";
      }

      const monitor = await prisma.monitor.update({
        where: { id: existing.id },
        data: {
          ...parsed.data,
          status: nextStatus,
        },
      });

      return reply.send({ monitor });
    }
  );

  // Remover monitor
  app.delete<{ Params: { id: string } }>(
    "/api/monitors/:id",
    async (request, reply) => {
      const existing = await prisma.monitor.findFirst({
        where: {
          id: request.params.id,
          userId: request.user.sub,
        },
      });

      if (!existing) {
        return reply.status(404).send({ error: "Monitor não encontrado." });
      }

      await prisma.monitor.delete({ where: { id: existing.id } });
      return reply.status(204).send();
    }
  );

  // Forçar checagem imediata
  app.post<{ Params: { id: string } }>(
    "/api/monitors/:id/check",
    async (request, reply) => {
      const monitor = await prisma.monitor.findFirst({
        where: {
          id: request.params.id,
          userId: request.user.sub,
        },
      });

      if (!monitor) {
        return reply.status(404).send({ error: "Monitor não encontrado." });
      }

      const result = await checkMonitor(monitor);
      return reply.send({ result });
    }
  );

  // Enviar alerta de teste para o webhook configurado
  app.post<{ Params: { id: string } }>(
    "/api/monitors/:id/test-webhook",
    async (request, reply) => {
      const monitor = await prisma.monitor.findFirst({
        where: {
          id: request.params.id,
          userId: request.user.sub,
        },
      });

      if (!monitor) {
        return reply.status(404).send({ error: "Monitor não encontrado." });
      }

      if (!monitor.webhookUrl) {
        return reply.status(400).send({
          error: "Este monitor não possui uma URL de webhook configurada.",
        });
      }

      const delivery = await sendWebhookAlert({
        webhookUrl: monitor.webhookUrl,
        event: "TEST",
        monitorName: monitor.name,
        monitorUrl: monitor.url,
        occurredAt: new Date(),
      });

      if (!delivery.delivered) {
        return reply.status(502).send({
          error: delivery.error ?? "Não foi possível entregar o webhook.",
        });
      }

      return reply.send({ ok: true, statusCode: delivery.statusCode });
    }
  );
}
