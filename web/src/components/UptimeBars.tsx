"use client";

import type { CheckRecord } from "@/lib/types";
import { formatDateTime } from "@/lib/api";

interface UptimeBarsProps {
  checks: CheckRecord[];
  slots?: number;
}

export function UptimeBars({ checks, slots = 30 }: UptimeBarsProps) {
  const ordered = [...checks]
    .sort(
      (a, b) =>
        new Date(a.checkedAt).getTime() - new Date(b.checkedAt).getTime()
    )
    .slice(-slots);

  const emptyCount = Math.max(0, slots - ordered.length);
  const items: Array<CheckRecord | null> = [
    ...Array.from({ length: emptyCount }, () => null),
    ...ordered,
  ];

  return (
    <div className="flex items-center gap-1" aria-label="Histórico de checagens">
      {items.map((check, index) => {
        if (!check) {
          return (
            <div
              key={`empty-${index}`}
              className="h-7 flex-1 rounded-xs bg-slate-800/70"
              title="Sem registro"
            />
          );
        }

        const label = `${check.isUp ? "Online" : "Fora do ar"} • ${
          check.statusCode ? `HTTP ${check.statusCode}` : "Sem resposta"
        } • ${check.responseTimeMs}ms • ${formatDateTime(check.checkedAt)}`;

        return (
          <div
            key={check.id}
            title={label}
            className={`h-7 flex-1 rounded-xs transition-opacity hover:opacity-80 ${
              check.isUp ? "bg-emerald-500" : "bg-rose-500"
            }`}
          />
        );
      })}
    </div>
  );
}
