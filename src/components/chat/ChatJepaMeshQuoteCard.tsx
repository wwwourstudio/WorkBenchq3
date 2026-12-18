import React, { useMemo, useState } from 'react';
import { Check, Cpu, PanelRightOpen, Play, Loader2 } from 'lucide-react';
import {
  activeJepaMeshStore,
  computeScaledMeshQuote,
  formatPricePerShot,
  type ActiveJepaMeshQuote,
  type MeshObjectivePreset,
  type MeshRunSummary,
} from '../../store/activeJepaMeshStore';
import { simulationStore } from '../../store/simulationStore';
import { simulateQasmStatevector } from '../../engine/quantumSolver';
import {
  extractFirstQasmBlock,
  type ChatArtifactPayload,
} from './ChatArtifactSplitPane';
import type { JepaMeshRecommendation } from '../../types/workbench';

interface ChatJepaMeshQuoteCardProps {
  messageId: string;
  promptText: string;
  assistantMarkdown: string;
  onDeployMeshSelection?: (
    selectedIds: string[],
    recommendation: JepaMeshRecommendation,
  ) => Promise<void> | void;
  onOpenArtifactPane?: (artifact: ChatArtifactPayload) => void;
  onNavigateCompute?: () => void;
}

const OBJECTIVE_OPTIONS: Array<{ id: MeshObjectivePreset; label: string }> = [
  { id: 'lower_cost', label: 'Cheapest' },
  { id: 'balanced', label: 'Balanced' },
  { id: 'max_fidelity', label: 'Max Fidelity' },
];

const SHOT_OPTIONS = [1000, 2000, 4000] as const;

export const ChatJepaMeshQuoteCard: React.FC<ChatJepaMeshQuoteCardProps> = React.memo(({
  messageId,
  promptText,
  assistantMarkdown,
  onDeployMeshSelection,
  onOpenArtifactPane,
  onNavigateCompute,
}) => {
  const [objective, setObjective] = useState<MeshObjectivePreset>('balanced');
  const [shots, setShots] = useState<number>(2000);
  const [running, setRunning] = useState(false);
  const [runResult, setRunResult] = useState<{
    summary: MeshRunSummary;
    topStates?: Array<{ bitstring: string; probPct: number }>;
  } | null>(null);
  const [runError, setRunError] = useState<string | null>(null);

  const qasmSource = useMemo(() => extractFirstQasmBlock(assistantMarkdown), [assistantMarkdown]);

  const quote: ActiveJepaMeshQuote = useMemo(() => {
    const querySeed = (promptText || assistantMarkdown.slice(0, 240)).trim();
    return computeScaledMeshQuote(querySeed, objective, shots);
  }, [assistantMarkdown, objective, promptText, shots]);

  const buildMeshArtifact = (latestRun?: MeshRunSummary): ChatArtifactPayload => ({
    id: `mesh_${messageId}`,
    kind: 'mesh',
    title: `${quote.recommendation.domainLabel} · ${quote.nodes.length} QPUs`,
    code: qasmSource ?? JSON.stringify(
      {
        domain: quote.recommendation.domainLabel,
        objective: quote.objective,
        shots: quote.shots,
        blendedPricePerShotUsd: quote.blendedPricePerShotUsd,
        totalRunUsd: quote.totalRunUsd,
        nodes: quote.nodes.map((n) => ({
          id: n.system.id,
          name: n.system.name,
          qubits: n.system.physicalQubits,
          shotSharePct: n.shotSharePct,
          pricePerShotUsd: n.pricePerShotUsd,
        })),
      },
      null,
      2,
    ),
    markdown: assistantMarkdown,
    meshQuote: quote,
    meshRun: latestRun ?? runResult?.summary,
    embeddedQasm: qasmSource ?? undefined,
  });

  const handleRunOnMesh = async () => {
    if (running) return;
    setRunning(true);
    setRunError(null);
    activeJepaMeshStore.applyQuote(quote);
    activeJepaMeshStore.setRunning(true);

    try {
      const selectedIds = quote.nodes.map((n) => n.system.id);
      if (onDeployMeshSelection) {
        await onDeployMeshSelection(selectedIds, quote.recommendation);
      }

      let expectationZ: number | undefined;
      let topStates: Array<{ bitstring: string; probPct: number }> | undefined;

      if (qasmSource) {
        try {
          const out = simulateQasmStatevector(qasmSource);
          expectationZ = Number(out.expectationZ.toFixed(3));
          const ranked: Array<{ idx: number; p: number }> = [];
          for (let i = 0; i < out.probs.length; i += 1) {
            if (out.probs[i] > 1e-4) ranked.push({ idx: i, p: out.probs[i] });
          }
          ranked.sort((a, b) => b.p - a.p);
          topStates = ranked.slice(0, 4).map(({ idx, p }) => ({
            bitstring: idx.toString(2).padStart(out.numQubits, '0'),
            probPct: Number((p * 100).toFixed(1)),
          }));
        } catch {
          // Non-fatal if QASM uses hardware-specific extensions
        }
      }

      // Advance simulation envelope smoothly to match JEPA recommendation
      simulationStore.updateEnvelope({
        epsQ15: quote.recommendation.q15EnvelopeSuggestion.epsQ15,
        maxDeltaQ15: quote.recommendation.q15EnvelopeSuggestion.maxDeltaQ15,
        maxResyncTicks: quote.recommendation.q15EnvelopeSuggestion.maxResyncTicks,
      });
      await simulationStore.executeSingleTick();

      const summary: MeshRunSummary = {
        label: quote.recommendation.domainLabel,
        shots: quote.shots,
        costUsd: quote.totalRunUsd,
        pricePerShotUsd: quote.blendedPricePerShotUsd,
        fidelityPct: quote.avgTwoQubitFidelityPct,
        nodeCount: quote.nodes.length,
        totalQubits: quote.totalPhysicalQubits,
        expectationZ,
        timestampMs: Date.now(),
      };

      activeJepaMeshStore.recordRun(summary);
      setRunResult({ summary, topStates });
    } catch (err) {
      activeJepaMeshStore.setRunning(false);
      setRunError(err instanceof Error ? err.message : 'Unable to execute on quantum mesh.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="mt-3 rounded-[12px] border border-white/[0.08] bg-[#13151A] p-3">
      {/* Header: Domain & Live Price-per-Shot Summary */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Cpu className="h-3.5 w-3.5 shrink-0 text-[#ff6e30]" />
          <span className="truncate text-[12px] font-semibold text-white">
            JEPA Mesh Quote
          </span>
          <span className="hidden sm:inline text-[11.5px] text-[#8E93A4]" aria-hidden="true">
            ·
          </span>
          <span className="hidden sm:inline truncate text-[11.5px] text-[#9BA1B0]">
            {quote.recommendation.domainLabel}
          </span>
        </div>

        <div className="flex items-center gap-2 font-mono text-[11.5px] tabular-nums">
          <span className="text-emerald-300 font-semibold">
            {formatPricePerShot(quote.blendedPricePerShotUsd)}/shot
          </span>
          <span className="text-[#5E6475]" aria-hidden="true">
            ·
          </span>
          <span className="text-white font-semibold">
            ${quote.totalRunUsd.toFixed(2)}
          </span>
          <span className="text-[#7E8494]">
            ({(quote.shots / 1000).toFixed(0)}k shots)
          </span>
        </div>
      </div>

      {/* Selected QPU Nodes (Clean Unboxed Typographic List) */}
      <div className="mt-2.5 space-y-1 border-t border-white/[0.06] pt-2">
        {quote.nodes.map((node) => (
          <div
            key={node.system.id}
            className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]"
          >
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="truncate font-medium text-[#E8EBF2]">{node.system.name}</span>
              <span className="text-[#5E6475]" aria-hidden="true">·</span>
              <span className="font-mono text-[11px] tabular-nums text-[#8E93A4]">
                {node.system.physicalQubits}Q
              </span>
              <span className="hidden sm:inline text-[#5E6475]" aria-hidden="true">·</span>
              <span className="hidden sm:inline font-mono text-[11px] tabular-nums text-[#8E93A4]">
                {(100 - node.system.twoQubitErrorPct).toFixed(2)}% 2Q
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] tabular-nums text-[#9BA1B0]">
              <span>{node.shotSharePct}%</span>
              <span className="text-[#5E6475]" aria-hidden="true">·</span>
              <span className="text-[#D6D9E2]">{formatPricePerShot(node.pricePerShotUsd)}/sh</span>
            </div>
          </div>
        ))}
      </div>

      {/* Controls: Objective + Shots + One-Click Run + Preview */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Mesh optimization mode"
            className="inline-flex items-center rounded-[8px] border border-white/[0.08] bg-[#0E1016] p-0.5"
          >
            {OBJECTIVE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={objective === opt.id}
                onClick={() => setObjective(opt.id)}
                className={`h-7 sm:h-6 rounded-[6px] px-2 text-[11px] font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                  objective === opt.id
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
                aria-pressed={shots === s}
                onClick={() => setShots(s)}
                className={`h-7 sm:h-6 rounded-[6px] px-2 font-mono text-[10.5px] tabular-nums whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                  shots === s
                    ? 'bg-[#1D212B] text-white font-semibold'
                    : 'text-[#8E93A4] hover:text-white'
                }`}
              >
                {s / 1000}k
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {onOpenArtifactPane && (
            <button
              type="button"
              onClick={() => onOpenArtifactPane(buildMeshArtifact())}
              className="inline-flex h-8 sm:h-7 items-center gap-1 rounded-[8px] border border-white/[0.1] bg-[#181B23] px-2.5 text-[11.5px] font-medium text-[#D6D9E2] whitespace-nowrap transition-colors hover:border-white/[0.2] hover:text-white focus-visible:outline-2 focus-visible:outline-accent"
            >
              <PanelRightOpen className="h-3 w-3 text-[#ff7a3d]" />
              <span>Preview</span>
            </button>
          )}

          <button
            type="button"
            disabled={running}
            onClick={() => void handleRunOnMesh()}
            className="wb-orange-cta inline-flex h-8 sm:h-7 items-center gap-1.5 rounded-[8px] px-3 text-[11.5px] font-semibold text-white whitespace-nowrap disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-accent"
          >
            {running ? (
              <>
                <Loader2 className="h-3 w-3 animate-spin" />
                <span>Running…</span>
              </>
            ) : runResult ? (
              <>
                <Check className="h-3 w-3" />
                <span>Run Again</span>
              </>
            ) : (
              <>
                <Play className="h-3 w-3" />
                <span>Run on Mesh</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Inline Execution Result */}
      {runError && (
        <div className="mt-2.5 rounded-[8px] border border-rose-500/35 bg-rose-500/10 px-2.5 py-1.5 font-mono text-[11px] text-rose-200">
          {runError}
        </div>
      )}

      {runResult && (
        <div className="mt-2.5 space-y-2 border-t border-white/[0.08] pt-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] tabular-nums">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[#9BA1B0]">
              <span className="font-semibold text-emerald-300">Executed</span>
              <span aria-hidden="true">·</span>
              <span>
                {runResult.summary.nodeCount} QPUs ({runResult.summary.totalQubits}Q)
              </span>
              <span aria-hidden="true">·</span>
              <span>{runResult.summary.fidelityPct}% 2Q</span>
              {typeof runResult.summary.expectationZ === 'number' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-white">⟨Z⟩ {runResult.summary.expectationZ.toFixed(3)}</span>
                </>
              )}
            </div>
            {onNavigateCompute && (
              <button
                type="button"
                onClick={onNavigateCompute}
                className="text-[11px] font-sans font-medium text-[#ff7a3d] hover:underline whitespace-nowrap"
              >
                Open Compute
              </button>
            )}
          </div>

          {runResult.topStates && runResult.topStates.length > 0 && (
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {runResult.topStates.map((st) => (
                <div
                  key={st.bitstring}
                  className="flex items-center gap-2 rounded-[8px] border border-white/[0.06] bg-[#0E1016] px-2.5 py-1 font-mono text-[10.5px] tabular-nums"
                >
                  <span className="shrink-0 font-semibold text-[#E8EBF2]">|{st.bitstring}⟩</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#1C202B]">
                    <div
                      className="h-full rounded-full bg-[#ff4d00]"
                      style={{ width: `${Math.min(100, Math.max(4, st.probPct))}%` }}
                    />
                  </div>
                  <span className="w-10 shrink-0 text-right text-[#9BA1B0]">
                    {st.probPct.toFixed(1)}%
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
});

ChatJepaMeshQuoteCard.displayName = 'ChatJepaMeshQuoteCard';
