import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  calculateMonitorMetrics,
  calculateOverallStatus,
  formatDuration,
} from "./metrics";

describe("calculateMonitorMetrics", () => {
  it("retorna valores nulos quando não há checagens", () => {
    const result = calculateMonitorMetrics([]);

    assert.deepEqual(result, {
      uptimePercentage: null,
      avgResponseTimeMs: null,
      totalChecks: 0,
      failedChecks: 0,
    });
  });

  it("calcula corretamente uptime (%) e latência média", () => {
    const result = calculateMonitorMetrics([
      { isUp: true, responseTimeMs: 100 },
      { isUp: true, responseTimeMs: 200 },
      { isUp: false, responseTimeMs: 300 },
      { isUp: true, responseTimeMs: 200 },
    ]);

    assert.deepEqual(result, {
      uptimePercentage: 75,
      avgResponseTimeMs: 200,
      totalChecks: 4,
      failedChecks: 1,
    });
  });

  it("arredonda o uptime para 2 casas decimais", () => {
    const result = calculateMonitorMetrics([
      { isUp: true, responseTimeMs: 50 },
      { isUp: true, responseTimeMs: 60 },
      { isUp: false, responseTimeMs: 70 },
    ]);

    assert.equal(result.uptimePercentage, 66.67);
    assert.equal(result.avgResponseTimeMs, 60);
  });
});

describe("calculateOverallStatus", () => {
  it("retorna OPERATIONAL quando todos os ativos estão UP", () => {
    assert.equal(calculateOverallStatus(["UP", "UP", "PAUSED"]), "OPERATIONAL");
  });

  it("retorna DEGRADED quando parte dos serviços está DOWN", () => {
    assert.equal(calculateOverallStatus(["UP", "DOWN"]), "DEGRADED");
  });

  it("retorna MAJOR_OUTAGE quando todos os serviços ativos estão DOWN", () => {
    assert.equal(
      calculateOverallStatus(["DOWN", "DOWN", "PAUSED"]),
      "MAJOR_OUTAGE"
    );
  });
});

describe("formatDuration", () => {
  it("formata segundos, minutos e horas corretamente", () => {
    const base = new Date("2026-12-28T00:00:00.000Z");

    assert.equal(
      formatDuration(base, new Date(base.getTime() + 45_000)),
      "45s"
    );
    assert.equal(
      formatDuration(base, new Date(base.getTime() + 125_000)),
      "2m 5s"
    );
    assert.equal(
      formatDuration(base, new Date(base.getTime() + 3_900_000)),
      "1h 5m"
    );
  });
});
