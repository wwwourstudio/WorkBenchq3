import React, { useEffect, useMemo, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  Code2,
  Copy,
  Cpu,
  Network,
  Play,
  ShieldCheck,
  X,
} from 'lucide-react';
import { experimentDossierStore } from '../../engine/experimentDossierStore';
import { simulateQasmStatevector } from '../../engine/quantumSolver';
import {
  formatPricePerShot,
  type ActiveJepaMeshQuote,
  type MeshRunSummary,
} from '../../store/activeJepaMeshStore';

export interface ChatArtifactPayload {
  id: string;
  kind: 'qasm' | 'lean' | 'mesh';
  title: string;
  code: string;
  markdown: string;
  meshQuote?: ActiveJepaMeshQuote;
  meshRun?: MeshRunSummary;
  embeddedQasm?: string;
}

export function extractFirstQasmBlock(markdown: string): string | null {
  const fenceRe = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  let match: RegExpExecArray | null = fenceRe.exec(markdown);
  while (match) {
    const lang = (match[1] ?? '').toLowerCase().trim();
    const body = (match[2] ?? '').trim();
    if (
      lang === 'qasm' ||
      lang === 'openqasm' ||
      lang === 'qasm3' ||
      /^OPENQASM\s+[23]\.0/i.test(body) ||
      (/\bqubit\[\d+\]/.test(body) && /\b(h|x|y|z|cx|cz|rx|ry|rz)\s+q\[/i.test(body))
    ) {
      return body;
    }
    match = fenceRe.exec(markdown);
  }
  return null;
}

export function extractFirstLeanBlock(
  markdown: string,
): { theoremName: string; code: string } | null {
  const fenceRe = /```(lean4?|lean)\n([\s\S]*?)```/i;
  const match = fenceRe.exec(markdown);
  if (!match) return null;
  const body = (match[2] ?? '').trim();
  const thm = /\b(?:theorem|lemma)\s+([a-zA-Z0-9_'.]+)/.exec(body);
  return {
    theoremName: thm?.[1] ?? 'lean4_witness',
    code: body,
  };
}

export function extractChatArtifact(
  markdown: string,
  id = 'artifact',
): ChatArtifactPayload | null {
  const qasm = extractFirstQasmBlock(markdown);
  if (qasm) {
    const qubitMatch = /qubit\[(\d+)\]/.exec(qasm) ?? /qreg\s+\w+\[(\d+)\]/.exec(qasm);
    const qLabel = qubitMatch ? `${qubitMatch[1]}Q OpenQASM Circuit` : 'OpenQASM 3.0 Circuit';
    return {
      id,
      kind: 'qasm',
      title: qLabel,
      code: qasm,
      markdown,
    };
  }
  const lean = extractFirstLeanBlock(markdown);
  if (lean) {
    return {
      id,
      kind: 'lean',
      title: lean.theoremName,
      code: lean.code,
      markdown,
    };
  }
  return null;
}

interface ChatArtifactSplitPaneProps {
  artifact: ChatArtifactPayload;
  onClose: () => void;
  onLoadQasmToComposer?: (qasm: string, runImmediately?: boolean) => void;
  onNavigateTab: (tab: string) => void;
}

export const ChatArtifactSplitPane: React.FC<ChatArtifactSplitPaneProps> = React.memo(
  ({ artifact, onClose, onLoadQasmToComposer, onNavigateTab }) => {
    const [activeView, setActiveView] = useState<'preview' | 'code'>(
      artifact.kind === 'lean' ? 'code' : 'preview',
    );
    const [runNonce, setRunNonce] = useState(0);
    const [copied, setCopied] = useState(false);
    const [savedDossier, setSavedDossier] = useState(false);

    const qasmToSim = artifact.kind === 'qasm' ? artifact.code : artifact.embeddedQasm ?? null;

    const simComputation = useMemo(() => {
      if (!qasmToSim) return { summary: null, error: null };
      void runNonce;
      try {
        const out = simulateQasmStatevector(qasmToSim);
        const ranked: Array<{ idx: number; p: number }> = [];
        for (let i = 0; i < out.probs.length; i += 1) {
          const p = out.probs[i];
          if (p > 1e-4) ranked.push({ idx: i, p });
        }
        ranked.sort((a, b) => b.p - a.p);
        const topStates = ranked.slice(0, 8).map(({ idx, p }) => ({
          bitstring: idx.toString(2).padStart(out.numQubits, '0'),
          probPct: Number((p * 100).toFixed(1)),
        }));
        return {
          summary: {
            numQubits: out.numQubits,
            gateCount: out.ops.length,
            depth: out.depth,
            expectationZ: Number(out.expectationZ.toFixed(3)),
            topStates,
            warnings: out.warnings,
          },
          error: null,
        };
      } catch (err) {
        return {
          summary: null,
          error: err instanceof Error ? err.message : 'Unable to simulate OpenQASM snippet.',
        };
      }
    }, [qasmToSim, runNonce]);

    const leanDeclarations = useMemo(() => {
      if (artifact.kind !== 'lean') return [];
      const matches: Array<{ kind: string; name: string }> = [];
      const re = /^\s*(theorem|lemma|def|structure|inductive)\s+([a-zA-Z0-9_'.]+)/gm;
      let m: RegExpExecArray | null = re.exec(artifact.code);
      while (m && matches.length < 8) {
        matches.push({ kind: m[1], name: m[2] });
        m = re.exec(artifact.code);
      }
      return matches;
    }, [artifact.code, artifact.kind]);

    const handleCopyCode = () => {
      navigator.clipboard?.writeText(artifact.code).catch(() => {});
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    };

    const handleSaveDossier = async () => {
      await experimentDossierStore.captureCurrentDossier({
        title: artifact.kind === 'lean' ? `Proof · ${artifact.title}` : artifact.title,
        qasmSource: qasmToSim ?? undefined,
        sourceStudio: 'chat',
        leanWitnessStatus: artifact.kind === 'lean' ? `Lean 4 · ${artifact.title}` : undefined,
        tags: ['chat_artifact_pane'],
      });
      setSavedDossier(true);
      window.setTimeout(() => setSavedDossier(false), 2400);
    };

    const codeLines = useMemo(() => artifact.code.split('\n'), [artifact.code]);

    useEffect(() => {
      const handleEsc = (e: KeyboardEvent) => {
        if (e.key === 'Escape') onClose();
      };
      window.addEventListener('keydown', handleEsc);
      return () => window.removeEventListener('keydown', handleEsc);
    }, [onClose]);

    return (
      <>
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[2px] lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
        <aside
          aria-label="Live Result Preview"
          className="fixed inset-y-0 right-0 z-50 flex w-[92vw] max-w-[420px] flex-col border-l border-white/[0.08] bg-[#13151A] shadow-2xl lg:static lg:z-auto lg:w-[360px] xl:w-[410px] lg:shrink-0 lg:shadow-none"
        >
          {/* Header */}
          <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-white/[0.08] px-3">
            <div className="flex min-w-0 items-center gap-2">
              {artifact.kind === 'mesh' ? (
                <Network className="h-3.5 w-3.5 shrink-0 text-[#ff7a3d]" />
              ) : artifact.kind === 'qasm' ? (
                <Cpu className="h-3.5 w-3.5 shrink-0 text-[#ff7a3d]" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              )}
              <span className="truncate font-mono text-[11.5px] font-semibold text-white">
                {artifact.title}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <div className="inline-flex items-center rounded-[8px] border border-white/[0.08] bg-[#0E1016] p-0.5">
                <button
                  type="button"
                  onClick={() => setActiveView('preview')}
                  className={`rounded-[6px] px-2 py-0.5 text-[10.5px] font-semibold transition-colors ${
                    activeView === 'preview'
                      ? 'bg-[#1D212B] text-white'
                      : 'text-[#8E93A4] hover:text-white'
                  }`}
                >
                  Preview
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('code')}
                  className={`rounded-[6px] px-2 py-0.5 text-[10.5px] font-semibold transition-colors ${
                    activeView === 'code'
                      ? 'bg-[#1D212B] text-white'
                      : 'text-[#8E93A4] hover:text-white'
                  }`}
                >
                  Source
                </button>
              </div>
              <button
                type="button"
                onClick={onClose}
                title="Close preview (Esc)"
                aria-label="Close preview"
                className="flex h-8 w-8 sm:h-7 sm:w-7 items-center justify-center rounded-[8px] text-[#8E93A4] transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline-2 focus-visible:outline-accent"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3 space-y-3">
            {activeView === 'preview' && artifact.kind === 'mesh' && artifact.meshQuote && (
              <>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  <div className="rounded-[9px] border border-white/[0.08] bg-[#0E1016] px-2 py-1.5">
                    <div className="text-[10px] text-[#7E8494]">QPUs</div>
                    <div className="font-mono text-[13px] font-semibold tabular-nums text-white">
                      {artifact.meshQuote.nodes.length}
                    </div>
                  </div>
                  <div className="rounded-[9px] border border-white/[0.08] bg-[#0E1016] px-2 py-1.5">
                    <div className="text-[10px] text-[#7E8494]">Qubits</div>
                    <div className="font-mono text-[13px] font-semibold tabular-nums text-white">
                      {artifact.meshQuote.totalPhysicalQubits}Q
                    </div>
                  </div>
                  <div className="rounded-[9px] border border-white/[0.08] bg-[#0E1016] px-2 py-1.5">
                    <div className="text-[10px] text-[#7E8494]">$/Shot</div>
                    <div className="font-mono text-[12px] font-semibold tabular-nums text-emerald-300">
                      {formatPricePerShot(artifact.meshQuote.blendedPricePerShotUsd)}
                    </div>
                  </div>
                  <div className="rounded-[9px] border border-white/[0.08] bg-[#0E1016] px-2 py-1.5">
                    <div className="text-[10px] text-[#7E8494]">Total</div>
                    <div className="font-mono text-[13px] font-semibold tabular-nums text-white">
                      ${artifact.meshQuote.totalRunUsd.toFixed(2)}
                    </div>
                  </div>
                </div>

                <div className="rounded-[10px] border border-white/[0.08] bg-[#0E1016] p-2.5 space-y-2.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-medium text-[#D6D9E2]">QPU Mesh Allocation</span>
                    <span className="font-mono text-[10.5px] tabular-nums text-[#8E93A4]">
                      {artifact.meshQuote.shots.toLocaleString('en-US')} shots · {artifact.meshQuote.avgTwoQubitFidelityPct}% 2Q
                    </span>
                  </div>

                  <div className="space-y-2">
                    {artifact.meshQuote.nodes.map((node) => (
                      <div key={node.system.id} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[11.5px]">
                          <span className="truncate font-medium text-white">{node.system.name}</span>
                          <span className="shrink-0 font-mono text-[11px] tabular-nums text-emerald-300">
                            {formatPricePerShot(node.pricePerShotUsd)}/sh
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#181B23]">
                            <div
                              className="h-full rounded-full bg-[#ff4d00]"
                              style={{ width: `${Math.max(8, node.shotSharePct)}%` }}
                            />
                          </div>
                          <span className="w-16 shrink-0 text-right font-mono text-[10.5px] tabular-nums text-[#8E93A4]">
                            {node.shotSharePct}% · ${node.subtotalUsd.toFixed(2)}
                          </span>
                        </div>
                        <div className="text-[10.5px] text-[#7E8494]">
                          {node.role} · {node.system.physicalQubits}Q · {node.system.connectivity}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-between border-t border-white/[0.06] pt-2 font-mono text-[10.5px] tabular-nums text-[#8E93A4]">
                    <span>75% QPU API: ${artifact.meshQuote.qpuApiPayout75Usd.toFixed(2)}</span>
                    <span>25% Platform: ${artifact.meshQuote.platformCut25Usd.toFixed(2)}</span>
                  </div>
                </div>

                {simComputation.summary && (
                  <div className="rounded-[10px] border border-white/[0.08] bg-[#0E1016] p-2.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-medium text-[#D6D9E2]">
                        Circuit Statevector ({simComputation.summary.numQubits}Q)
                      </span>
                      <span className="font-mono text-[10.5px] tabular-nums text-emerald-300">
                        ⟨Z⟩ {simComputation.summary.expectationZ.toFixed(3)}
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {simComputation.summary.topStates.slice(0, 6).map((st) => (
                        <div
                          key={st.bitstring}
                          className="flex items-center gap-2 font-mono text-[11px] tabular-nums"
                        >
                          <span className="w-14 shrink-0 font-semibold text-[#E8EBF2]">
                            |{st.bitstring}⟩
                          </span>
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#181B23]">
                            <div
                              className="h-full rounded-full bg-[#ff4d00]"
                              style={{ width: `${Math.min(100, Math.max(4, st.probPct))}%` }}
                            />
                          </div>
                          <span className="w-11 shrink-0 text-right text-[#9BA1B0]">
                            {st.probPct.toFixed(1)}%
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {activeView === 'preview' && artifact.kind === 'qasm' && (
              <>
                {simComputation.error ? (
                  <div className="rounded-[10px] border border-rose-500/35 bg-rose-500/10 px-3 py-2 font-mono text-[11px] text-rose-200">
                    {simComputation.error}
                  </div>
                ) : simComputation.summary ? (
                  <>
                    <div className="grid grid-cols-4 gap-1.5">
                      <div className="rounded-[9px] border border-white/[0.08] bg-[#0E1016] px-2 py-1.5">
                        <div className="text-[10px] text-[#7E8494]">Qubits</div>
                        <div className="font-mono text-[13px] font-semibold tabular-nums text-white">
                          {simComputation.summary.numQubits}Q
                        </div>
                      </div>
                      <div className="rounded-[9px] border border-white/[0.08] bg-[#0E1016] px-2 py-1.5">
                        <div className="text-[10px] text-[#7E8494]">Gates</div>
                        <div className="font-mono text-[13px] font-semibold tabular-nums text-white">
                          {simComputation.summary.gateCount}
                        </div>
                      </div>
                      <div className="rounded-[9px] border border-white/[0.08] bg-[#0E1016] px-2 py-1.5">
                        <div className="text-[10px] text-[#7E8494]">Depth</div>
                        <div className="font-mono text-[13px] font-semibold tabular-nums text-white">
                          {simComputation.summary.depth}
                        </div>
                      </div>
                      <div className="rounded-[9px] border border-white/[0.08] bg-[#0E1016] px-2 py-1.5">
                        <div className="text-[10px] text-[#7E8494]">⟨Z⟩</div>
                        <div className="font-mono text-[13px] font-semibold tabular-nums text-emerald-300">
                          {simComputation.summary.expectationZ.toFixed(3)}
                        </div>
                      </div>
                    </div>

                    <div className="rounded-[10px] border border-white/[0.08] bg-[#0E1016] p-2.5">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-[11px] font-medium text-[#D6D9E2]">
                          Statevector Distribution
                        </span>
                        <button
                          type="button"
                          onClick={() => setRunNonce((n) => n + 1)}
                          className="inline-flex items-center gap-1 rounded-[6px] border border-white/[0.08] bg-[#181B23] px-2 py-0.5 font-mono text-[10px] text-[#D6D9E2] transition-colors hover:border-[#ff4d00]/50 hover:text-white"
                        >
                          <Play className="h-2.5 w-2.5 text-[#ff7a3d]" />
                          Re-run
                        </button>
                      </div>

                      <div className="space-y-1.5">
                        {simComputation.summary.topStates.map((st) => (
                          <div
                            key={st.bitstring}
                            className="flex items-center gap-2 font-mono text-[11px] tabular-nums"
                          >
                            <span className="w-16 shrink-0 font-semibold text-[#E8EBF2]">
                              |{st.bitstring}⟩
                            </span>
                            <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#181B23]">
                              <div
                                className="h-full rounded-full bg-[#ff4d00]"
                                style={{ width: `${Math.min(100, Math.max(4, st.probPct))}%` }}
                              />
                            </div>
                            <span className="w-11 shrink-0 text-right text-[#9BA1B0]">
                              {st.probPct.toFixed(1)}%
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                ) : null}
              </>
            )}

            {activeView === 'preview' && artifact.kind === 'lean' && (
              <div className="rounded-[10px] border border-white/[0.08] bg-[#0E1016] p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-emerald-400">
                    Formal Lean 4 Witness
                  </span>
                  <span className="font-mono text-[10.5px] text-[#8E93A4]">
                    {codeLines.length} lines
                  </span>
                </div>
                <div className="font-mono text-[12px] font-semibold text-white">
                  {artifact.title}
                </div>
                {leanDeclarations.length > 0 && (
                  <div className="space-y-1 border-t border-white/[0.08] pt-2">
                    {leanDeclarations.map((decl) => (
                      <div
                        key={`${decl.kind}-${decl.name}`}
                        className="flex items-center gap-2 font-mono text-[11px]"
                      >
                        <span className="text-emerald-300">{decl.kind}</span>
                        <span className="truncate text-[#E8EBF2]">{decl.name}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeView === 'code' && (
              <div className="rounded-[10px] border border-white/[0.08] bg-[#0E1016] p-2.5">
                <div className="mb-2 flex items-center justify-between border-b border-white/[0.08] pb-2">
                  <span className="font-mono text-[10.5px] text-[#8E93A4]">
                    {artifact.kind === 'qasm'
                      ? 'OpenQASM 3.0'
                      : artifact.kind === 'mesh'
                        ? 'Mesh Spec'
                        : 'Lean 4'}{' '}
                    · {codeLines.length} lines
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="inline-flex items-center gap-1 rounded-[6px] border border-white/[0.08] bg-[#181B23] px-2 py-0.5 font-mono text-[10px] text-[#D6D9E2] transition-colors hover:text-white"
                  >
                    {copied ? (
                      <>
                        <Check className="h-2.5 w-2.5 text-emerald-400" />
                        <span className="text-emerald-300">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-2.5 w-2.5 text-[#8E93A4]" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
                <div className="overflow-x-auto font-mono text-[11px] leading-relaxed">
                  {codeLines.map((line, i) => (
                    <div key={i} className="flex gap-3">
                      <span className="w-6 shrink-0 select-none text-right text-[#565B6B]">
                        {i + 1}
                      </span>
                      <span className="whitespace-pre text-[#E2E6F0]">{line || ' '}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Clean Footer */}
          <div className="flex shrink-0 items-center justify-between gap-2 border-t border-white/[0.08] bg-[#101218] px-3 py-2">
            {artifact.kind === 'lean' ? (
              <button
                type="button"
                onClick={() => onNavigateTab('audit')}
                className="wb-orange-cta inline-flex h-7 items-center gap-1.5 rounded-[8px] px-2.5 text-[11px] font-semibold text-white whitespace-nowrap"
              >
                <ShieldCheck className="h-3 w-3" />
                <span>Open Agents & Proof</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (qasmToSim && onLoadQasmToComposer) {
                    onLoadQasmToComposer(qasmToSim, true);
                  }
                  onNavigateTab(artifact.kind === 'qasm' ? 'compiler' : 'qpus');
                }}
                className="wb-orange-cta inline-flex h-7 items-center gap-1.5 rounded-[8px] px-2.5 text-[11px] font-semibold text-white whitespace-nowrap"
              >
                <Code2 className="h-3 w-3" />
                <span>Open Quantum Compute</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleSaveDossier()}
              className="inline-flex h-7 items-center gap-1 rounded-[8px] border border-white/[0.1] bg-[#181B23] px-2.5 text-[11px] font-medium text-[#D6D9E2] transition-colors hover:border-white/[0.2] hover:text-white whitespace-nowrap"
            >
              {savedDossier ? (
                <>
                  <Check className="h-3 w-3 text-emerald-400" />
                  <span className="text-emerald-300">Saved</span>
                </>
              ) : (
                <>
                  <BookmarkPlus className="h-3 w-3 text-[#8E93A4]" />
                  <span>Save</span>
                </>
              )}
            </button>
          </div>
        </aside>
      </>
    );
  },
);

ChatArtifactSplitPane.displayName = 'ChatArtifactSplitPane';
