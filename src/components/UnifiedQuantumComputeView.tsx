import React, { useEffect, useMemo, useState } from 'react';
import {
  Box,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Cpu,
  Loader2,
  MessageSquare,
  Network,
  Play,
  Plug,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  PROBLEM_PRESET_PROMPTS,
  QPU_CATALOG_SYSTEMS,
  QPU_MODALITY_LABELS,
} from '../engine/qpuCatalogAndPricing';
import {
  activeJepaMeshStore,
  formatPricePerShot,
  useActiveJepaMesh,
  type MeshObjectivePreset,
} from '../store/activeJepaMeshStore';
import { simulationStore } from '../store/simulationStore';
import { useQpuMarket } from '../store/qpuMarketStore';
import type {
  ConnectedQpuNode,
  JepaMeshRecommendation,
  NavTab,
  QuantumMeshDoc,
} from '../types/workbench';

export type ComputeInspectorKey = 'none' | 'compiler' | 'mesh' | 'viewport' | 'marketplace';

interface UnifiedQuantumComputeViewProps {
  activeTab: 'qpus' | 'compiler' | 'mesh' | 'viewport';
  activeMesh: QuantumMeshDoc | null;
  fleetNodes: ConnectedQpuNode[];
  onDeploySelectionToMesh: (
    selectedIds: string[],
    recommendation: JepaMeshRecommendation,
  ) => Promise<void>;
  onOpenQpuConnect: () => void;
  onOpenMeshSync: () => void;
  onNavigateTab: (tab: NavTab) => void;
  onShowToast: (msg: string) => void;
  renderCompilerInspector: () => React.ReactNode;
  renderMeshInspector: () => React.ReactNode;
  renderViewportInspector: () => React.ReactNode;
  renderMarketplaceInspector: () => React.ReactNode;
}

const OBJECTIVE_OPTIONS: Array<{ id: MeshObjectivePreset; label: string }> = [
  { id: 'lower_cost', label: 'Cheapest' },
  { id: 'balanced', label: 'Balanced' },
  { id: 'max_fidelity', label: 'Max Fidelity' },
];

const SHOT_OPTIONS = [1000, 2000, 4000, 8000] as const;

export const UnifiedQuantumComputeView: React.FC<UnifiedQuantumComputeViewProps> = React.memo(({
  activeTab,
  activeMesh,
  fleetNodes,
  onDeploySelectionToMesh,
  onOpenQpuConnect,
  onOpenMeshSync,
  onNavigateTab,
  onShowToast,
  renderCompilerInspector,
  renderMeshInspector,
  renderViewportInspector,
  renderMarketplaceInspector,
}) => {
  const { quote, isRunning, lastRun } = useActiveJepaMesh();
  const market = useQpuMarket();
  const [promptInput, setPromptInput] = useState(quote.query);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'active'>('all');
  const [inspector, setInspector] = useState<ComputeInspectorKey>(() =>
    activeTab === 'compiler'
      ? 'compiler'
      : activeTab === 'mesh'
        ? 'mesh'
        : activeTab === 'viewport'
          ? 'viewport'
          : 'none',
  );

  // Sync inspector if user navigated specifically to compiler, mesh, or viewport from another page
  useEffect(() => {
    if (activeTab === 'compiler') setInspector('compiler');
    else if (activeTab === 'mesh') setInspector('mesh');
    else if (activeTab === 'viewport') setInspector('viewport');
  }, [activeTab]);

  const selectedIds = useMemo(
    () => new Set(quote.nodes.map((n) => n.system.id)),
    [quote.nodes],
  );

  const liveAvailableCatalog = useMemo(
    () => QPU_CATALOG_SYSTEMS.filter((s) => s.availability === 'available_now'),
    [],
  );

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = liveAvailableCatalog.filter((sys) => {
      if (filterMode === 'active' && !selectedIds.has(sys.id)) return false;
      if (!q) return true;
      return (
        sys.name.toLowerCase().includes(q) ||
        sys.vendorName.toLowerCase().includes(q) ||
        sys.architecture.toLowerCase().includes(q) ||
        sys.hardwareModality.toLowerCase().includes(q)
      );
    });
    // Selected QPUs float cleanly to the top
    return list.sort((a, b) => {
      const aSel = selectedIds.has(a.id) ? 0 : 1;
      const bSel = selectedIds.has(b.id) ? 0 : 1;
      if (aSel !== bSel) return aSel - bSel;
      return a.pricing.per1kShotsUsd - b.pricing.per1kShotsUsd;
    });
  }, [filterMode, liveAvailableCatalog, searchQuery, selectedIds]);

  const handleBuildMesh = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = promptInput.trim();
    if (!trimmed) return;
    const next = activeJepaMeshStore.buildForPrompt(trimmed);
    onShowToast(
      `JEPA built ${next.nodes.length}-QPU mesh (${formatPricePerShot(next.blendedPricePerShotUsd)}/shot)`,
    );
  };

  const handleRunActiveMesh = async () => {
    if (isRunning) return;
    activeJepaMeshStore.setRunning(true);
    try {
      const ids = quote.nodes.map((n) => n.system.id);
      await onDeploySelectionToMesh(ids, quote.recommendation);
      simulationStore.updateEnvelope({
        epsQ15: quote.recommendation.q15EnvelopeSuggestion.epsQ15,
        maxDeltaQ15: quote.recommendation.q15EnvelopeSuggestion.maxDeltaQ15,
        maxResyncTicks: quote.recommendation.q15EnvelopeSuggestion.maxResyncTicks,
      });
      await simulationStore.executeSingleTick();
      activeJepaMeshStore.recordRun({
        label: quote.recommendation.domainLabel,
        shots: quote.shots,
        costUsd: quote.totalRunUsd,
        pricePerShotUsd: quote.blendedPricePerShotUsd,
        fidelityPct: quote.avgTwoQubitFidelityPct,
        nodeCount: quote.nodes.length,
        totalQubits: quote.totalPhysicalQubits,
        timestampMs: Date.now(),
      });
      onShowToast(
        `Ran ${quote.shots.toLocaleString('en-US')} shots across ${quote.nodes.length} QPUs ($${quote.totalRunUsd.toFixed(2)})`,
      );
    } catch (err) {
      activeJepaMeshStore.setRunning(false);
      onShowToast(err instanceof Error ? err.message : 'Unable to execute quantum mesh.');
    }
  };

  const syncedCount = fleetNodes.filter((n) => n.status === 'synced').length;

  return (
    <div className="mx-auto w-full max-w-[1360px] space-y-5 px-3 pt-4 pb-20 sm:px-6 sm:pt-6 md:pb-6">
      {/* Header + Primary Actions */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-white">
            Compute
          </h1>
          <p className="text-[13px] text-[#8E93A4]">
            JEPA builds the optimal quantum mesh, computes price per shot, and executes circuits automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigateTab('chat')}
            className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-white/[0.1] bg-[#181B23] px-3 text-[12.5px] font-medium text-[#D6D9E2] transition-colors hover:border-white/[0.2] hover:text-white whitespace-nowrap"
          >
            <MessageSquare className="h-3.5 w-3.5 text-[#ff6e30]" />
            <span>Ask in Chat</span>
          </button>
          <button
            type="button"
            onClick={onOpenQpuConnect}
            className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-white/[0.1] bg-[#181B23] px-3 text-[12.5px] font-medium text-[#D6D9E2] transition-colors hover:border-white/[0.2] hover:text-white whitespace-nowrap"
          >
            <Plug className="h-3.5 w-3.5 text-[#8E93A4]" />
            <span>Link QPU</span>
          </button>
          <button
            type="button"
            onClick={onOpenMeshSync}
            className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-white/[0.1] bg-[#181B23] px-3 text-[12.5px] font-medium text-[#D6D9E2] transition-colors hover:border-white/[0.2] hover:text-white whitespace-nowrap"
          >
            <Network className="h-3.5 w-3.5 text-[#8E93A4]" />
            <span>{activeMesh ? activeMesh.name : `Fleet (${syncedCount})`}</span>
          </button>
        </div>
      </div>

      {/* AI Mesh Builder Bar */}
      <section
        aria-label="JEPA Quantum Mesh Builder"
        className="rounded-[14px] border border-white/[0.08] bg-[#13151A] p-4 space-y-3.5"
      >
        <form onSubmit={handleBuildMesh} className="flex flex-col gap-2.5 sm:flex-row">
          <div className="relative flex-1">
            <Sparkles className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#ff6e30]" />
            <input
              type="text"
              value={promptInput}
              onChange={(e) => setPromptInput(e.target.value)}
              placeholder="Describe your quantum workload (e.g., 120-node QAOA routing or Li2S ground-state energy)…"
              className="h-10 w-full rounded-[10px] border border-white/[0.1] bg-[#0E1016] pl-9 pr-3 text-[13px] text-white placeholder-[#6E7485] focus:border-[#ff4d00]/60 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-[10px] border border-white/[0.12] bg-[#181B23] px-4 text-[12.5px] font-semibold text-white transition-colors hover:border-[#ff4d00]/60 hover:bg-[#1E222D] whitespace-nowrap"
          >
            <Cpu className="h-3.5 w-3.5 text-[#ff6e30]" />
            <span>Build Mesh</span>
          </button>
          <button
            type="button"
            disabled={isRunning}
            onClick={() => void handleRunActiveMesh()}
            className="wb-orange-cta inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-[10px] px-4 text-[12.5px] font-semibold text-white whitespace-nowrap disabled:opacity-60"
          >
            {isRunning ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Running…</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                <span>Run Mesh · ${quote.totalRunUsd.toFixed(2)}</span>
              </>
            )}
          </button>
        </form>

        {/* Controls & Quick Presets */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-white/[0.06] pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {PROBLEM_PRESET_PROMPTS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setPromptInput(preset.prompt);
                  activeJepaMeshStore.buildForPrompt(preset.prompt);
                }}
                className="h-7 rounded-[8px] border border-white/[0.08] bg-[#0E1016] px-2.5 text-[11.5px] font-medium text-[#A6ACBC] transition-colors hover:border-white/[0.18] hover:text-white whitespace-nowrap"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Optimization objective"
              className="inline-flex items-center rounded-[8px] border border-white/[0.08] bg-[#0E1016] p-0.5"
            >
              {OBJECTIVE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => activeJepaMeshStore.setObjective(opt.id)}
                  className={`h-7 rounded-[6px] px-2.5 text-[11.5px] font-medium whitespace-nowrap transition-colors ${
                    quote.objective === opt.id
                      ? 'bg-[#1D212B] text-white'
                      : 'text-[#8E93A4] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div
              role="group"
              aria-label="Shot count"
              className="inline-flex items-center rounded-[8px] border border-white/[0.08] bg-[#0E1016] p-0.5"
            >
              {SHOT_OPTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => activeJepaMeshStore.setShots(s)}
                  className={`h-7 rounded-[6px] px-2 font-mono text-[11px] tabular-nums whitespace-nowrap transition-colors ${
                    quote.shots === s
                      ? 'bg-[#1D212B] text-white font-semibold'
                      : 'text-[#8E93A4] hover:text-white'
                  }`}
                >
                  {s / 1000}k
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 4-Column Tabular KPI Strip */}
      <section aria-label="Active Mesh Metrics" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-[12px] border border-white/[0.08] bg-[#13151A] p-4">
          <div className="text-[12px] text-[#8E93A4]">Active Mesh</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-white">
            {quote.nodes.length} {quote.nodes.length === 1 ? 'QPU' : 'QPUs'}
          </div>
          <div className="mt-1 truncate text-[12px] text-[#7E8494]">
            {quote.recommendation.domainLabel}
          </div>
        </div>

        <div className="rounded-[12px] border border-white/[0.08] bg-[#13151A] p-4">
          <div className="text-[12px] text-[#8E93A4]">Pooled Capacity</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-white">
            {quote.totalPhysicalQubits.toLocaleString('en-US')}
            <span className="ml-1 text-xs font-normal text-[#8E93A4]">qubits</span>
          </div>
          <div className="mt-1 font-mono text-[12px] tabular-nums text-[#7E8494]">
            {quote.shots.toLocaleString('en-US')} shots allocated
          </div>
        </div>

        <div className="rounded-[12px] border border-white/[0.08] bg-[#13151A] p-4">
          <div className="text-[12px] text-[#8E93A4]">Blended Price per Shot</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-emerald-300">
            {formatPricePerShot(quote.blendedPricePerShotUsd)}
          </div>
          <div className="mt-1 font-mono text-[12px] tabular-nums text-[#7E8494]">
            ${quote.totalRunUsd.toFixed(2)} total · 75% QPU / 25% fee
          </div>
        </div>

        <div className="rounded-[12px] border border-white/[0.08] bg-[#13151A] p-4">
          <div className="text-[12px] text-[#8E93A4]">Expected 2Q Fidelity</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-white">
            {quote.avgTwoQubitFidelityPct.toFixed(2)}%
          </div>
          <div className="mt-1 text-[12px] text-[#7E8494]">
            {lastRun
              ? `Last run: ${lastRun.shots.toLocaleString('en-US')} sh · $${lastRun.costUsd.toFixed(2)}`
              : quote.recommendation.recommendedAnsatz.split('+')[0].trim()}
          </div>
        </div>
      </section>

      {/* Active Mesh & Live Shot Pricing Table */}
      <section
        aria-label="Quantum Hardware and Shot Pricing"
        className="rounded-[14px] border border-white/[0.08] bg-[#13151A] overflow-hidden"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] px-4 py-3">
          <div>
            <h2 className="text-[14px] font-semibold text-white">
              Mesh Nodes &amp; Price per Shot
            </h2>
            <p className="text-[12px] text-[#8E93A4]">
              JEPA selects complementary processors automatically. Click any row to include or remove it.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6E7485]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter QPUs…"
                className="h-8 w-44 rounded-[8px] border border-white/[0.08] bg-[#0E1016] pl-8 pr-2.5 text-[12px] text-white placeholder-[#6E7485] focus:border-white/[0.2] focus:outline-none"
              />
            </div>

            <div className="inline-flex items-center rounded-[8px] border border-white/[0.08] bg-[#0E1016] p-0.5">
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className={`h-7 rounded-[6px] px-2.5 text-[11.5px] font-medium transition-colors ${
                  filterMode === 'all' ? 'bg-[#1D212B] text-white' : 'text-[#8E93A4] hover:text-white'
                }`}
              >
                All ({liveAvailableCatalog.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('active')}
                className={`h-7 rounded-[6px] px-2.5 text-[11.5px] font-medium transition-colors ${
                  filterMode === 'active'
                    ? 'bg-[#1D212B] text-white'
                    : 'text-[#8E93A4] hover:text-white'
                }`}
              >
                In Mesh ({quote.nodes.length})
              </button>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-white/[0.06] bg-[#0E1016]/70 text-[11.5px] font-medium text-[#7E8494]">
                <th className="px-4 py-2.5">Processor</th>
                <th className="px-3 py-2.5 text-right">Qubits</th>
                <th className="px-3 py-2.5 text-right">2Q Fidelity</th>
                <th className="px-3 py-2.5 text-right">$/Shot</th>
                <th className="px-3 py-2.5 text-right">$/1k Shots</th>
                <th className="px-3 py-2.5">Share</th>
                <th className="px-4 py-2.5 text-right">Mesh</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] text-[12.5px]">
              {filteredCatalog.map((sys) => {
                const activeNode = quote.nodes.find((n) => n.system.id === sys.id);
                const isSelected = Boolean(activeNode);
                const book = market.books?.[sys.id];
                const grossPer1k = book
                  ? book.bestAskPer1kCents / 100
                  : sys.pricing.per1kShotsUsd / 0.75;
                const grossPerShot = grossPer1k / 1000;

                return (
                  <tr
                    key={sys.id}
                    onClick={() => activeJepaMeshStore.toggleSystem(sys.id)}
                    className={`cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-[#181B23]/80 hover:bg-[#1D212B]'
                        : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <td className="px-4 py-3">
                      <div className="font-medium text-white">{sys.name}</div>
                      <div className="mt-0.5 text-[11.5px] text-[#7E8494]">
                        {sys.vendorName} · {QPU_MODALITY_LABELS[sys.hardwareModality]} · {sys.connectivity}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-[#D6D9E2]">
                      {sys.physicalQubits}Q
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-[#D6D9E2]">
                      {(100 - sys.twoQubitErrorPct).toFixed(2)}%
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-medium tabular-nums text-emerald-300">
                      {formatPricePerShot(grossPerShot)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-[#9BA1B0]">
                      ${grossPer1k.toFixed(2)}
                    </td>
                    <td className="px-3 py-3 font-mono text-[11.5px] tabular-nums text-[#9BA1B0]">
                      {activeNode ? `${activeNode.shotSharePct}% (${activeNode.shotsAllocated})` : '—'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        aria-pressed={isSelected}
                        onClick={(e) => {
                          e.stopPropagation();
                          activeJepaMeshStore.toggleSystem(sys.id);
                        }}
                        className={`inline-flex h-8 sm:h-7 items-center gap-1 rounded-[7px] border px-2.5 text-[11.5px] font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                          isSelected
                            ? 'border-[#ff4d00]/50 bg-[#ff4d00]/15 text-white'
                            : 'border-white/[0.1] bg-[#0E1016] text-[#9BA1B0] hover:border-white/[0.2] hover:text-white'
                        }`}
                      >
                        {isSelected ? (
                          <>
                            <Check className="h-3 w-3 text-[#ff6e30]" />
                            <span>Active</span>
                          </>
                        ) : (
                          <span>Add</span>
                        )}
                      </button>
                    </td>
                  </tr>
                );
              })}
              {filteredCatalog.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center">
                    <p className="text-[13px] text-[#9BA1B0]">
                      No quantum processors match your current filter.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setFilterMode('all');
                      }}
                      className="mt-2.5 inline-flex h-8 items-center rounded-[8px] border border-white/[0.12] bg-[#181B23] px-3 text-[12px] font-medium text-white hover:border-white/[0.25] focus-visible:outline-2 focus-visible:outline-accent"
                    >
                      Reset filters
                    </button>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* On-Demand Deep Technical Inspectors (Collapsed by default for speed & simplicity) */}
      <section
        aria-label="Advanced Compute Inspectors"
        className="rounded-[14px] border border-white/[0.08] bg-[#13151A]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="text-[13px] font-semibold text-white">Under the Hood</span>
            <span className="text-[12px] text-[#7E8494]">
              Optional technical tools managed automatically by AI
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'compiler', label: 'Compiler & QIR', icon: Code2 },
                { id: 'mesh', label: 'Mesh & FTQC', icon: Network },
                { id: 'viewport', label: '4D Lattice', icon: Box },
                { id: 'marketplace', label: 'Full Catalog', icon: Cpu },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const open = inspector === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-expanded={open}
                  onClick={() => setInspector(open ? 'none' : item.id)}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-[8px] border px-3 text-[12px] font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                    open
                      ? 'border-[#ff4d00]/55 bg-[#1D212B] text-white'
                      : 'border-white/[0.08] bg-[#0E1016] text-[#9BA1B0] hover:border-white/[0.18] hover:text-white'
                  }`}
                >
                  <Icon className={`h-3.5 w-3.5 ${open ? 'text-[#ff6e30]' : ''}`} />
                  <span>{item.label}</span>
                  {open ? (
                    <ChevronUp className="h-3 w-3 text-[#8E93A4]" />
                  ) : (
                    <ChevronDown className="h-3 w-3 text-[#8E93A4]" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {inspector !== 'none' && (
          <div className="border-t border-white/[0.08] p-3 sm:p-5">
            {inspector === 'compiler' && renderCompilerInspector()}
            {inspector === 'mesh' && renderMeshInspector()}
            {inspector === 'viewport' && renderViewportInspector()}
            {inspector === 'marketplace' && renderMarketplaceInspector()}
          </div>
        )}
      </section>
    </div>
  );
});

UnifiedQuantumComputeView.displayName = 'UnifiedQuantumComputeView';
