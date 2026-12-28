import "dotenv/config";
import Fastify from "fastify";
import cors from "@fastify/cors";
import cookie from "@fastify/cookie";
import jwt from "@fastify/jwt";
import { prisma } from "./lib/prisma";
import { authRoutes } from "./routes/auth";
import { monitorRoutes } from "./routes/monitors";
import { statusRoutes } from "./routes/status";
import { startMonitorWorker, stopMonitorWorker } from "./services/worker";

const app = Fastify({ logger: true });

const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret) {
  throw new Error("JWT_SECRET não configurada no arquivo .env");
}

await app.register(cors, {
  origin: process.env.FRONTEND_URL ?? "http://localhost:3000",
  credentials: true,
});

await app.register(cookie);

await app.register(jwt, {
  secret: jwtSecret,
  cookie: {
    cookieName: "pulsewatch_token",
    signed: false,
  },
  sign: {
    expiresIn: "7d",
  },
});

app.get("/health", async (_request, reply) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return reply.send({
      status: "ok",
      database: "connected",
      timestamp: new Date().toISOString(),
    });
  } catch {
    return reply.status(503).send({
      status: "error",
      database: "disconnected",
    });
  }
});

await app.register(authRoutes);
await app.register(monitorRoutes);
await app.register(statusRoutes);

app.addHook("onClose", async () => {
  stopMonitorWorker();
});

const port = Number(process.env.PORT ?? 3333);

try {
  await app.listen({ port, host: "0.0.0.0" });
  console.log(`PulseWatch API rodando em http://localhost:${port}`);
  startMonitorWorker(app.log);
} catch (error) {
  app.log.error(error);
  process.exit(1);
}
