import { useSyncExternalStore } from 'react';
import {
  QPU_API_PAYOUT_PCT,
  QPU_SYSTEM_BY_ID,
  WORKBENCHQ_PLATFORM_FEE_PCT,
  solveJepaProblemToMesh,
} from '../engine/qpuCatalogAndPricing';
import type {
  JepaMeshRecommendation,
  JepaRefinementMode,
  QpuCatalogSystem,
} from '../types/workbench';

export type MeshObjectivePreset = 'lower_cost' | 'balanced' | 'max_fidelity';

export interface ScaledMeshNodeBreakdown {
  system: QpuCatalogSystem;
  role: string;
  shotSharePct: number;
  shotsAllocated: number;
  pricePerShotUsd: number;
  subtotalUsd: number;
  fitScore: number;
}

export interface ActiveJepaMeshQuote {
  query: string;
  objective: MeshObjectivePreset;
  shots: number;
  recommendation: JepaMeshRecommendation;
  nodes: ScaledMeshNodeBreakdown[];
  totalPhysicalQubits: number;
  avgTwoQubitFidelityPct: number;
  blendedPricePerShotUsd: number;
  totalRunUsd: number;
  qpuApiPayout75Usd: number;
  platformCut25Usd: number;
}

export interface MeshRunSummary {
  label: string;
  shots: number;
  costUsd: number;
  pricePerShotUsd: number;
  fidelityPct: number;
  nodeCount: number;
  totalQubits: number;
  expectationZ?: number;
  timestampMs: number;
}

export interface ActiveJepaMeshState {
  quote: ActiveJepaMeshQuote;
  isRunning: boolean;
  lastRun: MeshRunSummary | null;
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function formatPricePerShot(usd: number): string {
  if (!Number.isFinite(usd) || usd <= 0) return '$0.0000';
  if (usd < 0.001) return `$${usd.toFixed(4)}`;
  if (usd < 0.1) return `$${usd.toFixed(4)}`;
  return `$${usd.toFixed(3)}`;
}

export function computeScaledMeshQuote(
  query: string,
  objective: MeshObjectivePreset = 'balanced',
  shotsOverride?: number,
  customSystemIds?: string[],
): ActiveJepaMeshQuote {
  const rec = solveJepaProblemToMesh(query, {
    includeUpcoming: false,
    maxNodes: 3,
    configuredProviders: {},
    refinement: objective as JepaRefinementMode,
  });

  const shots = Math.max(256, Math.min(32000, Math.round(shotsOverride ?? rec.estimatedShotsPerRun ?? 2000)));
  const ids =
    customSystemIds && customSystemIds.length > 0
      ? customSystemIds.filter((id) => Boolean(QPU_SYSTEM_BY_ID[id]))
      : rec.recommendedSystemIds;

  const effectiveIds = ids.length > 0 ? ids : rec.recommendedSystemIds;

  const rawRoles = effectiveIds.map((id, idx) => {
    const existing = rec.systemRoles.find((r) => r.systemId === id);
    return {
      systemId: id,
      role: existing?.role ?? (idx === 0 ? 'Primary Quantum Processor' : `Mesh Node #${idx + 1}`),
      shotSharePct:
        existing?.shotSharePct ??
        (effectiveIds.length === 1
          ? 100
          : effectiveIds.length === 2
            ? idx === 0
              ? 60
              : 40
            : Math.round(100 / effectiveIds.length)),
      fitScore: existing?.fitScore ?? 92,
    };
  });

  const shareTotal = rawRoles.reduce((sum, r) => sum + r.shotSharePct, 0) || 100;
  const nodes: ScaledMeshNodeBreakdown[] = rawRoles
    .map((r) => {
      const system = QPU_SYSTEM_BY_ID[r.systemId];
      if (!system) return null;
      const normalizedShare = Math.round((r.shotSharePct / shareTotal) * 100);
      const shotsAllocated = Math.max(1, Math.round((shots * normalizedShare) / 100));
      const wholesalePricePerShot = system.pricing.per1kShotsUsd / 1000;
      const grossPricePerShot = wholesalePricePerShot / (QPU_API_PAYOUT_PCT / 100);
      const subtotalUsd = round2(grossPricePerShot * shotsAllocated);
      return {
        system,
        role: r.role,
        shotSharePct: normalizedShare,
        shotsAllocated,
        pricePerShotUsd: round4(grossPricePerShot),
        subtotalUsd,
        fitScore: r.fitScore,
      };
    })
    .filter((entry): entry is ScaledMeshNodeBreakdown => Boolean(entry));

  const totalRunUsd = round2(
    nodes.reduce((sum, n) => sum + n.subtotalUsd, 0),
  );
  const blendedPricePerShotUsd = round4(totalRunUsd / Math.max(1, shots));
  const platformCut25Usd = round2(totalRunUsd * (WORKBENCHQ_PLATFORM_FEE_PCT / 100));
  const qpuApiPayout75Usd = round2(Math.max(0, totalRunUsd - platformCut25Usd));
  const totalPhysicalQubits = nodes.reduce((sum, n) => sum + n.system.physicalQubits, 0);
  const avgErrPct =
    nodes.length > 0
      ? nodes.reduce((sum, n) => sum + n.system.twoQubitErrorPct * (n.shotSharePct / 100), 0)
      : 0.28;
  const avgTwoQubitFidelityPct = Number(Math.max(90, Math.min(99.99, 100 - avgErrPct)).toFixed(2));

  return {
    query: rec.query,
    objective,
    shots,
    recommendation: {
      ...rec,
      recommendedSystemIds: nodes.map((n) => n.system.id),
      estimatedShotsPerRun: shots,
      estimatedGrossUsdPerRun: totalRunUsd,
      platformCut25Usd,
      qpuApiPayout75Usd,
    },
    nodes,
    totalPhysicalQubits,
    avgTwoQubitFidelityPct,
    blendedPricePerShotUsd,
    totalRunUsd,
    qpuApiPayout75Usd,
    platformCut25Usd,
  };
}

class ActiveJepaMeshStore {
  private state: ActiveJepaMeshState = {
    quote: computeScaledMeshQuote(
      'Balanced multi-QPU superconducting and trapped-ion mesh for variational simulation',
      'balanced',
      2000,
    ),
    isRunning: false,
    lastRun: null,
  };

  private listeners = new Set<() => void>();

  getSnapshot = (): ActiveJepaMeshState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private emit() {
    for (const listener of this.listeners) {
      listener();
    }
  }

  applyQuote(quote: ActiveJepaMeshQuote) {
    this.state = {
      ...this.state,
      quote,
    };
    this.emit();
  }

  buildForPrompt(
    query: string,
    opts?: { objective?: MeshObjectivePreset; shots?: number; customSystemIds?: string[] },
  ): ActiveJepaMeshQuote {
    const objective = opts?.objective ?? this.state.quote.objective;
    const shots = opts?.shots ?? this.state.quote.shots;
    const nextQuote = computeScaledMeshQuote(query, objective, shots, opts?.customSystemIds);
    this.state = {
      ...this.state,
      quote: nextQuote,
    };
    this.emit();
    return nextQuote;
  }

  setObjective(objective: MeshObjectivePreset): ActiveJepaMeshQuote {
    return this.buildForPrompt(this.state.quote.query, {
      objective,
      shots: this.state.quote.shots,
    });
  }

  setShots(shots: number): ActiveJepaMeshQuote {
    return this.buildForPrompt(this.state.quote.query, {
      objective: this.state.quote.objective,
      shots,
      customSystemIds: this.state.quote.nodes.map((n) => n.system.id),
    });
  }

  toggleSystem(systemId: string): ActiveJepaMeshQuote {
    const currentIds = this.state.quote.nodes.map((n) => n.system.id);
    const exists = currentIds.includes(systemId);
    let nextIds: string[];
    if (exists) {
      nextIds = currentIds.length > 1 ? currentIds.filter((id) => id !== systemId) : currentIds;
    } else {
      nextIds = [...currentIds.slice(0, 5), systemId];
    }
    return this.buildForPrompt(this.state.quote.query, {
      objective: this.state.quote.objective,
      shots: this.state.quote.shots,
      customSystemIds: nextIds,
    });
  }

  setRunning(isRunning: boolean) {
    if (this.state.isRunning === isRunning) return;
    this.state = { ...this.state, isRunning };
    this.emit();
  }

  recordRun(summary: MeshRunSummary) {
    this.state = {
      ...this.state,
      isRunning: false,
      lastRun: summary,
    };
    this.emit();
  }
}

export const activeJepaMeshStore = new ActiveJepaMeshStore();

export function useActiveJepaMesh(): ActiveJepaMeshState {
  return useSyncExternalStore(
    activeJepaMeshStore.subscribe,
    activeJepaMeshStore.getSnapshot,
    activeJepaMeshStore.getSnapshot,
  );
}
