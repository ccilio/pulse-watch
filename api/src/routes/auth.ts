import type { FastifyInstance, FastifyReply } from "fastify";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { authenticate } from "../middlewares/authenticate";

const COOKIE_NAME = "pulsewatch_token";

const registerSchema = z.object({
  name: z.string().trim().min(2, "Informe seu nome (mínimo 2 caracteres)."),
  email: z.string().trim().email("Informe um e-mail válido.").toLowerCase(),
  password: z.string().min(6, "A senha deve ter pelo menos 6 caracteres."),
});

const loginSchema = z.object({
  email: z.string().trim().email("Informe um e-mail válido.").toLowerCase(),
  password: z.string().min(1, "Informe sua senha."),
});

function setSessionCookie(reply: FastifyReply, token: string) {
  reply.setCookie(COOKIE_NAME, token, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 7, // 7 dias
  });
}

export async function authRoutes(app: FastifyInstance) {
  // Cadastro
  app.post("/api/auth/register", async (request, reply) => {
    const parsed = registerSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply
        .status(400)
        .send({ error: parsed.error.issues[0]?.message ?? "Dados inválidos." });
    }

    const { name, email, password } = parsed.data;

    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      return reply
        .status(409)
        .send({ error: "Já existe uma conta com este e-mail." });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: { name, email, passwordHash },
      select: { id: true, name: true, email: true, createdAt: true },
    });

    const token = await reply.jwtSign({
      sub: user.id,
      name: user.name,
      email: user.email,
    });

    setSessionCookie(reply, token);

    return reply.status(201).send({ user });
  });

  // Login
  app.post("/api/auth/login", async (request, reply) => {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply
        .status(400)
        .send({ error: parsed.error.issues[0]?.message ?? "Dados inválidos." });
    }

    const { email, password } = parsed.data;

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return reply.status(401).send({ error: "E-mail ou senha inválidos." });
    }

    const validPassword = await bcrypt.compare(password, user.passwordHash);
    if (!validPassword) {
      return reply.status(401).send({ error: "E-mail ou senha inválidos." });
    }

    const token = await reply.jwtSign({
      sub: user.id,
      name: user.name,
      email: user.email,
    });

    setSessionCookie(reply, token);

    return reply.send({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
      },
    });
  });

  // Logout
  app.post("/api/auth/logout", async (_request, reply) => {
    reply.clearCookie(COOKIE_NAME, { path: "/" });
    return reply.send({ ok: true });
  });

  // Sessão atual
  app.get(
    "/api/auth/me",
    { preHandler: [authenticate] },
    async (request, reply) => {
      const user = await prisma.user.findUnique({
        where: { id: request.user.sub },
        select: { id: true, name: true, email: true, createdAt: true },
      });

      if (!user) {
        return reply.status(401).send({ error: "Usuário não encontrado." });
      }

      return reply.send({ user });
    }
  );
}
