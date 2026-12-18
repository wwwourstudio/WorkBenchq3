import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import {
  BrainCircuit,
  ChevronDown,
  ChevronUp,
  History,
  Loader2,
  MessageSquare,
  Pause,
  Play,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import { hilbertJepaController } from '../engine/hilbertJepaController';
import { jepaFunctionBus } from '../engine/jepaFunctionBus';
import { evaluateLeanVerificationSuite, leanSuiteLabel } from '../engine/leanSpecs';
import { ivlExpQ15 } from '../engine/formalMath';
import { useJepaEvolutionSnapshot } from './JepaModuleShell';
import { shallowEqualObject, simulationStore, useSimSelector } from '../store/simulationStore';
import type { NavTab } from '../types/workbench';

export type AgentsInspectorKey = 'none' | 'neural' | 'audit' | 'releases';

interface UnifiedAgentsProofViewProps {
  activeTab: 'neural' | 'audit' | 'releases';
  onNavigateTab: (tab: NavTab) => void;
  onQuickRunStress: () => void;
  onShowToast: (msg: string) => void;
  renderNeuralInspector: () => React.ReactNode;
  renderAuditInspector: () => React.ReactNode;
  renderReleasesInspector: () => React.ReactNode;
}

export const UnifiedAgentsProofView: React.FC<UnifiedAgentsProofViewProps> = React.memo(({
  activeTab,
  onNavigateTab,
  onQuickRunStress,
  onShowToast,
  renderNeuralInspector,
  renderAuditInspector,
  renderReleasesInspector,
}) => {
  const jepaEvo = useJepaEvolutionSnapshot();
  const hilbertSnap = useSyncExternalStore(
    hilbertJepaController.subscribe,
    hilbertJepaController.getSnapshot,
    hilbertJepaController.getSnapshot,
  );

  const simSlice = useSimSelector(
    (s) => ({
      envelope: s.envelope,
      tiles: s.tiles,
      weightsQ15: s.weightsQ15,
      sealedWindows: s.sealedWindows,
      depth: s.solverResult.depth,
      gateCount: s.solverResult.gateCount,
      jepaState: s.jepaState,
      stressRunning: s.stressRunning,
      stressProgress: s.stressProgress,
      stressResult: s.stressResult,
    }),
    shallowEqualObject,
  );

  const [mpcBusy, setMpcBusy] = useState(false);
  const [mpcResultNote, setMpcResultNote] = useState<string | null>(null);
  const [inspector, setInspector] = useState<AgentsInspectorKey>(() =>
    activeTab === 'audit' ? 'audit' : activeTab === 'releases' ? 'releases' : 'none',
  );

  useEffect(() => {
    if (activeTab === 'audit') setInspector('audit');
    else if (activeTab === 'releases') setInspector('releases');
  }, [activeTab]);

  const leanSuite = useMemo(() => {
    const bsdInterval = ivlExpQ15(
      -simSlice.envelope.epsQ15 / 32768 - 0.04,
      -simSlice.envelope.epsQ15 / 32768 + 0.04,
    );
    return evaluateLeanVerificationSuite({
      envelope: simSlice.envelope,
      tiles: simSlice.tiles,
      weightsQ15: simSlice.weightsQ15,
      sealedWindows: simSlice.sealedWindows,
      depth: simSlice.depth,
      gateCount: simSlice.gateCount,
      bsdInterval,
    });
  }, [
    simSlice.envelope,
    simSlice.tiles,
    simSlice.weightsQ15,
    simSlice.sealedWindows,
    simSlice.depth,
    simSlice.gateCount,
  ]);
  const leanLabel = leanSuiteLabel(leanSuite);

  const handleToggleAutopilot = () => {
    const halted = hilbertJepaController.toggleKillSwitch();
    onShowToast(
      halted
        ? 'JEPA Autopilot paused.'
        : 'JEPA Autopilot resumed.',
    );
  };

  const handleRunMpcStep = async () => {
    if (mpcBusy) return;
    setMpcBusy(true);
    try {
      const plan = await jepaFunctionBus.runDeterministicMpcPlan();
      const note = `Selected ${plan.bestCandidate.label} (−${plan.bestCandidate.energyDropPct}% energy · IBP ${
        plan.bestCandidate.ibpVerified ? 'verified' : 'clamped'
      })`;
      setMpcResultNote(note);
      onShowToast(note);
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Unable to run MPC planning step.');
    } finally {
      setMpcBusy(false);
    }
  };

  const handleRunFullVerification = () => {
    onQuickRunStress();
    void simulationStore.executeSingleTick();
  };

  const recentReleases = jepaEvo.releases.slice(0, 3);
  const autopilotPaused = hilbertSnap.killSwitchEngaged;

  return (
    <div className="mx-auto w-full max-w-[1360px] space-y-5 px-3 pt-4 pb-20 sm:px-6 sm:pt-6 md:pb-6">
      {/* Header + Primary Actions */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-white">
            Verify
          </h1>
          <p className="text-[13px] text-[#8E93A4]">
            JEPA autopilot, formal Lean 4 proofs, 200k stress checks, and release backups in one workspace.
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
            onClick={handleToggleAutopilot}
            className={`inline-flex h-9 items-center gap-1.5 rounded-[10px] border px-3 text-[12.5px] font-medium whitespace-nowrap transition-colors ${
              autopilotPaused
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20'
                : 'border-white/[0.1] bg-[#181B23] text-[#D6D9E2] hover:border-white/[0.2] hover:text-white'
            }`}
          >
            {autopilotPaused ? (
              <>
                <Play className="h-3.5 w-3.5 text-emerald-400" />
                <span>Resume Autopilot</span>
              </>
            ) : (
              <>
                <Pause className="h-3.5 w-3.5 text-[#8E93A4]" />
                <span>Pause Autopilot</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={simSlice.stressRunning}
            onClick={handleRunFullVerification}
            className="wb-orange-cta inline-flex h-9 items-center gap-1.5 rounded-[10px] px-4 text-[12.5px] font-semibold text-white whitespace-nowrap disabled:opacity-60"
          >
            {simSlice.stressRunning ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Verifying {simSlice.stressProgress}%</span>
              </>
            ) : (
              <>
                <Zap className="h-3.5 w-3.5" />
                <span>Run Full Verification</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* 3-Column Unified Overview Cards */}
      <section aria-label="Autopilot, Proofs, and Releases Overview" className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Pillar 1: JEPA Autopilot & Neural Engine */}
        <div className="flex flex-col justify-between rounded-[14px] border border-white/[0.08] bg-[#13151A] p-4 space-y-4">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BrainCircuit className="h-4 w-4 text-[#ff6e30]" />
                <h2 className="text-[14px] font-semibold text-white">JEPA Autopilot</h2>
              </div>
              <span
                className={`font-mono text-[11px] font-medium ${
                  autopilotPaused ? 'text-amber-300' : 'text-emerald-300'
                }`}
              >
                {autopilotPaused ? 'Paused' : 'Active'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <div className="rounded-[9px] border border-white/[0.06] bg-[#0E1016] px-3 py-2">
                <div className="text-[11px] text-[#7E8494]">Generation</div>
                <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-white">
                  Gen {jepaEvo.totalGenerations}
                </div>
              </div>
              <div className="rounded-[9px] border border-white/[0.06] bg-[#0E1016] px-3 py-2">
                <div className="text-[11px] text-[#7E8494]">Latent Energy</div>
                <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-white">
                  {(simSlice.jepaState.latentEnergyQ15 / 32768).toFixed(4)}
                </div>
              </div>
            </div>

            <p className="text-[12px] leading-relaxed text-[#8E93A4]">
              {mpcResultNote ??
                'AI continuously tunes Q15 gate thresholds and predicts multi-QPU drift without manual intervention.'}
            </p>
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
            <button
              type="button"
              disabled={mpcBusy}
              onClick={() => void handleRunMpcStep()}
              className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-white/[0.1] bg-[#181B23] px-3 text-[12px] font-medium text-white transition-colors hover:border-[#ff4d00]/55 hover:bg-[#1E222D] disabled:opacity-50 whitespace-nowrap"
            >
              <Sparkles className={`h-3.5 w-3.5 text-[#ff6e30] ${mpcBusy ? 'animate-spin' : ''}`} />
              <span>{mpcBusy ? 'Running MPC…' : 'Run 8×8 MPC'}</span>
            </button>
            <button
              type="button"
              onClick={() => setInspector(inspector === 'neural' ? 'none' : 'neural')}
              className="text-[12px] font-medium text-[#9BA1B0] hover:text-white whitespace-nowrap"
            >
              {inspector === 'neural' ? 'Hide Neural' : 'Inspect Details'}
            </button>
          </div>
        </div>

        {/* Pillar 2: Formal Lean 4 Proofs & 200k Stress */}
        <div className="flex flex-col justify-between rounded-[14px] border border-white/[0.08] bg-[#13151A] p-4 space-y-4">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                <h2 className="text-[14px] font-semibold text-white">Formal Proofs &amp; Stress</h2>
              </div>
              <span
                className={`font-mono text-[11px] font-medium ${
                  leanSuite.allPassed ? 'text-emerald-300' : 'text-amber-300'
                }`}
              >
                {leanLabel}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <div className="rounded-[9px] border border-white/[0.06] bg-[#0E1016] px-3 py-2">
                <div className="text-[11px] text-[#7E8494]">Q15 Envelope</div>
                <div className="mt-0.5 font-mono text-[13px] font-semibold tabular-nums text-white">
                  ε={simSlice.envelope.epsQ15} · Δ={simSlice.envelope.maxDeltaQ15}
                </div>
              </div>
              <div className="rounded-[9px] border border-white/[0.06] bg-[#0E1016] px-3 py-2">
                <div className="text-[11px] text-[#7E8494]">200k Stress</div>
                <div className="mt-0.5 font-mono text-[13px] font-semibold tabular-nums text-emerald-300">
                  {simSlice.stressRunning
                    ? `${simSlice.stressProgress}%`
                    : simSlice.stressResult
                      ? `${simSlice.stressResult.counterexampleCount === 0 ? '0 Violations' : `${simSlice.stressResult.counterexampleCount} Warn`}`
                      : 'Ready'}
                </div>
              </div>
            </div>

            <p className="text-[12px] leading-relaxed text-[#8E93A4]">
              Every circuit and mesh run is checked against Lean 4 stability invariants and deterministic Q15 bounds.
            </p>
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
            <button
              type="button"
              disabled={simSlice.stressRunning}
              onClick={handleRunFullVerification}
              className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-white/[0.1] bg-[#181B23] px-3 text-[12px] font-medium text-white transition-colors hover:border-[#ff4d00]/55 hover:bg-[#1E222D] disabled:opacity-50 whitespace-nowrap"
            >
              <Zap className="h-3.5 w-3.5 text-[#ff6e30]" />
              <span>200k Stress</span>
            </button>
            <button
              type="button"
              onClick={() => setInspector(inspector === 'audit' ? 'none' : 'audit')}
              className="text-[12px] font-medium text-[#9BA1B0] hover:text-white whitespace-nowrap"
            >
              {inspector === 'audit' ? 'Hide Proofs' : 'Inspect Details'}
            </button>
          </div>
        </div>

        {/* Pillar 3: Hash-Chained Releases & Backups */}
        <div className="flex flex-col justify-between rounded-[14px] border border-white/[0.08] bg-[#13151A] p-4 space-y-4">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-[#9BA1B0]" />
                <h2 className="text-[14px] font-semibold text-white">Verified Releases</h2>
              </div>
              <span
                className={`font-mono text-[11px] font-medium ${
                  jepaEvo.chainValid ? 'text-emerald-300' : 'text-rose-400'
                }`}
              >
                {jepaEvo.chainValid ? 'Chain OK' : 'Chain Warn'} · {jepaEvo.releases.length}
              </span>
            </div>

            {recentReleases.length > 0 ? (
              <div className="space-y-1.5 pt-1">
                {recentReleases.map((rel) => (
                  <div
                    key={rel.id}
                    className="flex items-center justify-between gap-2 rounded-[8px] border border-white/[0.06] bg-[#0E1016] px-2.5 py-1.5 text-[11.5px]"
                  >
                    <span className="truncate font-medium text-[#E8EBF2]">
                      {rel.versionLabel || rel.summary || rel.id.slice(0, 12)}
                    </span>
                    <span className="shrink-0 font-mono text-[10.5px] tabular-nums text-[#7E8494]">
                      {(rel.integritySha256 || '').slice(0, 7) || 'sealed'}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="pt-1 text-[12px] leading-relaxed text-[#8E93A4]">
                Automatic snapshots seal each verified JEPA state and mesh configuration into a tamper-evident ledger.
              </p>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
            <span className="font-mono text-[11px] tabular-nums text-[#7E8494]">
              {jepaEvo.releases.length} {jepaEvo.releases.length === 1 ? 'snapshot' : 'snapshots'} saved
            </span>
            <button
              type="button"
              onClick={() => setInspector(inspector === 'releases' ? 'none' : 'releases')}
              className="text-[12px] font-medium text-[#9BA1B0] hover:text-white whitespace-nowrap"
            >
              {inspector === 'releases' ? 'Hide Vault' : 'Inspect Vault'}
            </button>
          </div>
        </div>
      </section>

      {/* On-Demand Deep Technical Inspectors */}
      <section
        aria-label="Advanced Agents and Proof Inspectors"
        className="rounded-[14px] border border-white/[0.08] bg-[#13151A]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="text-[13px] font-semibold text-white">Under the Hood</span>
            <span className="text-[12px] text-[#7E8494]">
              Expand full telemetry, theorem proofs, or release history on demand
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'neural', label: 'Neural Engine', icon: BrainCircuit },
                { id: 'audit', label: 'Lean 4 & Stress', icon: ShieldCheck },
                { id: 'releases', label: 'Release Vault', icon: History },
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
            {inspector === 'neural' && renderNeuralInspector()}
            {inspector === 'audit' && renderAuditInspector()}
            {inspector === 'releases' && renderReleasesInspector()}
          </div>
        )}
      </section>
    </div>
  );
});

UnifiedAgentsProofView.displayName = 'UnifiedAgentsProofView';
