"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Activity, LayoutDashboard, LogOut } from "lucide-react";
import { apiFetch } from "@/lib/api";
import type { User } from "@/lib/types";

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [checkedAuth, setCheckedAuth] = useState(false);

  useEffect(() => {
    let active = true;

    apiFetch<{ user: User }>("/api/auth/me")
      .then((data) => {
        if (active) setUser(data.user);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setCheckedAuth(true);
      });

    return () => {
      active = false;
    };
  }, [pathname]);

  async function handleLogout() {
    await apiFetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    setUser(null);
    router.push("/");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-20 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5">
        <Link
          href="/"
          className="flex items-center gap-2.5 font-semibold text-slate-100"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
            <Activity className="h-4 w-4" />
          </span>
          <span className="tracking-tight">PulseWatch</span>
        </Link>

        <nav className="flex items-center gap-2 text-sm">
          <Link
            href="/"
            className={`rounded-lg px-3 py-1.5 transition-colors ${
              pathname === "/"
                ? "bg-slate-800 text-white"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Status Público
          </Link>

          {checkedAuth && user ? (
            <>
              <Link
                href="/dashboard"
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-colors ${
                  pathname.startsWith("/dashboard")
                    ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30"
                    : "text-slate-300 hover:bg-slate-800"
                }`}
              >
                <LayoutDashboard className="h-4 w-4" />
                Dashboard
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-rose-300"
                title={`Sair (${user.name})`}
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">Sair</span>
              </button>
            </>
          ) : checkedAuth ? (
            <>
              <Link
                href="/login"
                className="rounded-lg px-3 py-1.5 text-slate-300 transition-colors hover:bg-slate-800"
              >
                Entrar
              </Link>
              <Link
                href="/register"
                className="rounded-lg bg-emerald-500 px-3.5 py-1.5 font-medium text-slate-950 transition-colors hover:bg-emerald-400"
              >
                Criar conta
              </Link>
            </>
          ) : null}
        </nav>
      </div>
    </header>
  );
}
