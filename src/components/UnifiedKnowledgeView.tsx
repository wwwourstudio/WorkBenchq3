import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import {
  ArrowRight,
  BookOpen,
  Compass,
  Cpu,
  FlaskConical,
  Gem,
  HelpCircle,
  LayoutGrid,
  Loader2,
  MessageSquare,
  Search,
  Sparkles,
  Swords,
  Telescope,
  Wrench,
} from 'lucide-react';
import { knowledgeResearchStore } from '../engine/knowledgeBridge';
import { hubTotals, useKernelHub } from '../services/useKernelHub';
import type {
  KnowledgeStudioStage,
  NavTab,
  SavedResearchReport,
  WikiPaperDoc,
} from '../types/workbench';

export type KnowledgeMode =
  | 'overview'
  | 'wiki'
  | 'kernels'
  | 'research'
  | 'lean'
  | 'army'
  | 'chip'
  | 'rna';

interface UnifiedKnowledgeViewProps {
  activeTab: 'overview' | 'research' | 'kernels';
  knowledgeStage: KnowledgeStudioStage;
  onChangeKnowledgeStage: (stage: KnowledgeStudioStage) => void;
  wikiPapers: WikiPaperDoc[];
  savedReports: SavedResearchReport[];
  cloudSynced: boolean;
  onSelectPaperId: (paperId: string) => void;
  onFocusKernelId: (kernelId: string | null) => void;
  onNavigateTab: (tab: NavTab) => void;
  onShowToast: (msg: string) => void;
  renderKernelsTool: () => React.ReactNode;
  renderKnowledgeStudioTool: () => React.ReactNode;
}

const MODE_TO_STAGE: Partial<Record<KnowledgeMode, KnowledgeStudioStage>> = {
  wiki: 'article',
  research: 'research',
  lean: 'compiler',
  army: 'army',
  chip: 'chip',
  rna: 'rna',
};

const STAGE_TO_MODE: Record<KnowledgeStudioStage, KnowledgeMode> = {
  article: 'wiki',
  research: 'research',
  compiler: 'lean',
  army: 'army',
  chip: 'chip',
  rna: 'rna',
};

const KNOWLEDGE_TABS: Array<{
  id: KnowledgeMode;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'wiki', label: 'Wiki', icon: BookOpen },
  { id: 'kernels', label: 'Kernels', icon: Gem },
  { id: 'research', label: 'Research', icon: Telescope },
  { id: 'lean', label: 'Lean', icon: Wrench },
  { id: 'army', label: 'Army', icon: Swords },
  { id: 'chip', label: 'Chip', icon: Cpu },
  { id: 'rna', label: 'RNA', icon: FlaskConical },
];

function formatUsdCents(cents: number): string {
  if (!Number.isFinite(cents) || cents <= 0) return '$0';
  const dollars = cents / 100;
  return dollars >= 1000
    ? `$${(dollars / 1000).toFixed(1)}k`
    : `$${dollars.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
}

export const UnifiedKnowledgeView: React.FC<UnifiedKnowledgeViewProps> = React.memo(({
  activeTab,
  knowledgeStage,
  onChangeKnowledgeStage,
  wikiPapers,
  savedReports,
  cloudSynced,
  onSelectPaperId,
  onFocusKernelId,
  onNavigateTab,
  onShowToast,
  renderKernelsTool,
  renderKnowledgeStudioTool,
}) => {
  const kernelHub = useKernelHub();
  const totals = useMemo(() => hubTotals(kernelHub), [kernelHub]);
  const researchSnap = useSyncExternalStore(
    knowledgeResearchStore.subscribe,
    knowledgeResearchStore.getSnapshot,
    knowledgeResearchStore.getSnapshot,
  );
  const isResearchRunning =
    researchSnap.phase === 'starting' ||
    researchSnap.phase === 'polling_plan' ||
    researchSnap.phase === 'polling_report';

  const [queryInput, setQueryInput] = useState('');
  const [mode, setMode] = useState<KnowledgeMode>(() => {
    if (activeTab === 'kernels') return 'kernels';
    if (activeTab === 'research') return 'research';
    return 'overview';
  });

  // Sync top-level route triggers (e.g. clicking a Kernel notification or Deep Research link from Chat)
  useEffect(() => {
    if (activeTab === 'kernels') {
      setMode('kernels');
    } else if (activeTab === 'research') {
      setMode('research');
    }
  }, [activeTab]);

  // Keep active mode in sync when internal studio tools navigate across stages (e.g., Wiki -> Lean or Chip -> Wiki)
  useEffect(() => {
    if (mode !== 'overview' && mode !== 'kernels') {
      const mapped = STAGE_TO_MODE[knowledgeStage];
      if (mapped && mapped !== mode) setMode(mapped);
    }
  }, [knowledgeStage, mode]);

  const normalizedQuery = queryInput.trim().toLowerCase();

  const filteredPapers = useMemo(() => {
    if (!normalizedQuery) return wikiPapers.slice(0, 4);
    return wikiPapers
      .filter((p) =>
        `${p.title} ${p.domain} ${p.theoremName ?? ''} ${p.abstract}`
          .toLowerCase()
          .includes(normalizedQuery),
      )
      .slice(0, 5);
  }, [normalizedQuery, wikiPapers]);

  const filteredKernels = useMemo(() => {
    const items = kernelHub.kernels;
    if (!normalizedQuery) return items.slice(0, 4);
    return items
      .filter((k) =>
        `${k.title} ${k.statement} ${k.domain} ${k.tags.join(' ')}`
          .toLowerCase()
          .includes(normalizedQuery),
      )
      .slice(0, 5);
  }, [kernelHub.kernels, normalizedQuery]);

  const filteredReports = useMemo(() => {
    if (!normalizedQuery) return savedReports.slice(0, 4);
    return savedReports
      .filter((r) =>
        `${r.title} ${r.prompt} ${r.reportMarkdown.slice(0, 400)}`
          .toLowerCase()
          .includes(normalizedQuery),
      )
      .slice(0, 5);
  }, [normalizedQuery, savedReports]);

  const selectMode = (nextMode: KnowledgeMode) => {
    const targetStage = MODE_TO_STAGE[nextMode];
    if (targetStage) onChangeKnowledgeStage(targetStage);
    setMode(nextMode);
  };

  const handleLaunchResearch = (customPrompt?: string) => {
    const q = (customPrompt ?? queryInput).trim();
    if (q) {
      knowledgeResearchStore.resetForNewResearch(q);
      setQueryInput(q);
      onShowToast('Loaded question into Deep Research.');
    }
    onChangeKnowledgeStage('research');
    setMode('research');
  };

  const handleOpenPaper = (paper: WikiPaperDoc) => {
    onSelectPaperId(paper.id);
    onChangeKnowledgeStage('article');
    setMode('wiki');
  };

  const handleOpenKernel = (kernelId: string) => {
    onFocusKernelId(kernelId);
    setMode('kernels');
  };

  const handleOpenReport = (report: SavedResearchReport) => {
    knowledgeResearchStore.loadSavedReport(report);
    onChangeKnowledgeStage('research');
    setMode('research');
  };

  const openGuide = () => {
    window.dispatchEvent(new CustomEvent('wb:open-guide', { detail: { section: 'knowledge' } }));
  };

  return (
    <div className="mx-auto w-full max-w-[1380px] space-y-4 px-3 pt-4 pb-20 sm:px-6 sm:pt-5 md:pb-8">
      {/* Single Clean Header + Unified Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-white">
              Knowledge
            </h1>
            <span className="font-mono text-[11.5px] tabular-nums text-[#8E93A4]">
              {wikiPapers.length} papers · {totals.open + totals.solved} kernels · {savedReports.length} reports
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openGuide}
            title="Open Knowledge Guide"
            className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-white/[0.08] bg-[#13151A] px-2.5 text-[12px] font-medium text-[#9BA1B0] transition-colors hover:border-white/[0.18] hover:text-white focus-visible:outline-2 focus-visible:outline-accent whitespace-nowrap"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Guide</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('chat')}
            className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-white/[0.1] bg-[#181B23] px-3 text-[12px] font-medium text-[#D6D9E2] transition-colors hover:border-white/[0.2] hover:text-white focus-visible:outline-2 focus-visible:outline-accent whitespace-nowrap"
          >
            <MessageSquare className="h-3.5 w-3.5 text-[#ff6e30]" />
            <span>Ask in Chat</span>
          </button>

          {mode === 'overview' && (
            <button
              type="button"
              onClick={() => handleLaunchResearch()}
              className="wb-orange-cta inline-flex h-8 items-center gap-1.5 rounded-[8px] px-3.5 text-[12px] font-semibold text-white whitespace-nowrap focus-visible:outline-2 focus-visible:outline-accent"
            >
              {isResearchRunning ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Research Running</span>
                </>
              ) : (
                <>
                  <Telescope className="h-3.5 w-3.5" />
                  <span>Start Research</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Single Unified Mode Strip (Replaces Double Tool Bars & Nested Drawers) */}
      <nav
        role="tablist"
        aria-label="Knowledge workspaces"
        className="no-scrollbar flex items-center gap-1 overflow-x-auto rounded-[12px] border border-white/[0.08] bg-[#13151A] p-1"
      >
        {KNOWLEDGE_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = mode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => selectMode(tab.id)}
              className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[8px] px-3 text-[12.5px] font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                active
                  ? 'bg-[#1D212B] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                  : 'text-[#8E93A4] hover:bg-white/[0.04] hover:text-white'
              }`}
            >
              <Icon className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-[#ff6e30]' : ''}`} />
              <span>{tab.label}</span>
              {tab.id === 'research' && isResearchRunning && (
                <Loader2 className="h-3 w-3 animate-spin text-[#ff6e30]" />
              )}
            </button>
          );
        })}
      </nav>

      {/* MODE 1: OVERVIEW */}
      {mode === 'overview' && (
        <div className="space-y-4">
          {/* Single Search & Deep Research Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleLaunchResearch();
            }}
            className="flex flex-col gap-2 rounded-[14px] border border-white/[0.08] bg-[#13151A] p-3 sm:flex-row"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E7485]" />
              <input
                type="text"
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                placeholder="Search Wiki, Kernels, or reports — or press Enter to start Deep Research…"
                aria-label="Search Knowledge or start Deep Research"
                className="h-10 w-full rounded-[10px] border border-white/[0.08] bg-[#0E1016] pl-9 pr-3 text-[13px] text-white placeholder-[#6E7485] focus:border-[#ff4d00]/60 focus:outline-none"
              />
            </div>
            {queryInput.trim().length > 0 && (
              <button
                type="button"
                onClick={() => setQueryInput('')}
                className="inline-flex h-10 shrink-0 items-center justify-center rounded-[10px] border border-white/[0.08] bg-[#181B23] px-3.5 text-[12.5px] font-medium text-[#9BA1B0] transition-colors hover:border-white/[0.18] hover:text-white whitespace-nowrap"
              >
                Clear
              </button>
            )}
            <button
              type="submit"
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-[10px] border border-white/[0.1] bg-[#181B23] px-4 text-[12.5px] font-semibold text-white transition-colors hover:border-[#ff4d00]/55 hover:bg-[#1E222D] focus-visible:outline-2 focus-visible:outline-accent whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#ff6e30]" />
              <span>Research</span>
            </button>
          </form>

          {/* 3-Column Primary Content Cards: Wiki, Kernels, Research */}
          <section
            aria-label="Wiki, Kernels, and Research Overview"
            className="grid grid-cols-1 gap-4 lg:grid-cols-3"
          >
            {/* Wiki */}
            <div className="flex flex-col justify-between rounded-[14px] border border-white/[0.08] bg-[#13151A] p-4 space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <BookOpen className="h-4 w-4 text-emerald-400" />
                    <h2 className="text-[14px] font-semibold text-white">Wiki</h2>
                  </div>
                  <span className="font-mono text-[11px] tabular-nums text-[#9BA1B0]">
                    {wikiPapers.length} papers · {cloudSynced ? 'Synced' : 'Local'}
                  </span>
                </div>

                {filteredPapers.length > 0 ? (
                  <div className="space-y-1.5">
                    {filteredPapers.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleOpenPaper(p)}
                        className="flex w-full items-center justify-between gap-2 rounded-[8px] border border-white/[0.06] bg-[#0E1016] px-2.5 py-2 text-left text-[12px] transition-colors hover:border-white/[0.16] hover:bg-[#181B23] focus-visible:outline-2 focus-visible:outline-accent"
                      >
                        <span className="truncate font-medium text-[#E8EBF2]">{p.title}</span>
                        <span className="shrink-0 font-mono text-[10.5px] text-[#7E8494]">
                          {p.domain.replace(/_/g, ' ')}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-[12px] leading-relaxed text-[#8E93A4]">
                    {normalizedQuery
                      ? 'No wiki papers match your search.'
                      : 'Verified Lean 4 papers and theorem notes appear here.'}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
                <button
                  type="button"
                  onClick={() => selectMode('lean')}
                  className="text-[12px] font-medium text-[#9BA1B0] hover:text-white focus-visible:outline-2 focus-visible:outline-accent whitespace-nowrap"
                >
                  Open Lean
                </button>
                <button
                  type="button"
                  onClick={() => selectMode('wiki')}
                  className="inline-flex items-center gap-1 text-[12px] font-medium text-[#ff7a3d] hover:underline focus-visible:outline-2 focus-visible:outline-accent whitespace-nowrap"
                >
                  <span>Browse Wiki</span>
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            </div>

            {/* Kernels */}
            <div className="flex flex-col justify-between rounded-[14px] border border-white/[0.08] bg-[#13151A] p-4 space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Gem className="h-4 w-4 text-[#ff6e30]" />
                    <h2 className="text-[14px] font-semibold text-white">Kernels</h2>
                  </div>
                  <span className="font-mono text-[11px] tabular-nums text-emerald-300">
                    {totals.open} open · {totals.solved} solved
                  </span>
                </div>

                {filteredKernels.length > 0 ? (
                  <div className="space-y-1.5">
                    {filteredKernels.map((k) => (
                      <button
                        key={k.id}
                        type="button"
                        onClick={() => handleOpenKernel(k.id)}
                        className="flex w-full items-center justify-between gap-2 rounded-[8px] border border-white/[0.06] bg-[#0E1016] px-2.5 py-2 text-left text-[12px] transition-colors hover:border-white/[0.16] hover:bg-[#181B23] focus-visible:outline-2 focus-visible:outline-accent"
                      >
                        <span className="truncate font-medium text-[#E8EBF2]">{k.title}</span>
                        <span
                          className={`shrink-0 font-mono text-[10.5px] tabular-nums ${
                            k.status === 'solved' ? 'text-emerald-300' : 'text-[#9BA1B0]'
                          }`}
                        >
                          {k.status === 'solved'
                            ? 'Solved'
                            : k.target
                              ? `ε≤${k.target.maxEpsQ15}`
                              : 'Open'}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-[12px] leading-relaxed text-[#8E93A4]">
                    {normalizedQuery
                      ? 'No kernels match your search.'
                      : 'Groth16 SNARK targets and bounties sync here automatically.'}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
                <span className="font-mono text-[11px] tabular-nums text-[#7E8494]">
                  {formatUsdCents(totals.openBountyCents)} bounties · {totals.waitingOnDevice} ready
                </span>
                <button
                  type="button"
                  onClick={() => selectMode('kernels')}
                  className="inline-flex items-center gap-1 text-[12px] font-medium text-[#ff7a3d] hover:underline focus-visible:outline-2 focus-visible:outline-accent whitespace-nowrap"
                >
                  <span>Open Kernels</span>
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            </div>

            {/* Research */}
            <div className="flex flex-col justify-between rounded-[14px] border border-white/[0.08] bg-[#13151A] p-4 space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Compass className="h-4 w-4 text-[#9BA1B0]" />
                    <h2 className="text-[14px] font-semibold text-white">Research</h2>
                  </div>
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      isResearchRunning ? 'text-[#ff7a3d]' : 'text-[#9BA1B0]'
                    }`}
                  >
                    {isResearchRunning ? 'Running' : `${savedReports.length} saved`}
                  </span>
                </div>

                {filteredReports.length > 0 ? (
                  <div className="space-y-1.5">
                    {filteredReports.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => handleOpenReport(r)}
                        className="flex w-full items-center justify-between gap-2 rounded-[8px] border border-white/[0.06] bg-[#0E1016] px-2.5 py-2 text-left text-[12px] transition-colors hover:border-white/[0.16] hover:bg-[#181B23] focus-visible:outline-2 focus-visible:outline-accent"
                      >
                        <span className="truncate font-medium text-[#E8EBF2]">{r.title}</span>
                        <span className="shrink-0 font-mono text-[10.5px] text-[#7E8494]">
                          Report
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-[12px] leading-relaxed text-[#8E93A4]">
                    {normalizedQuery
                      ? 'No saved reports match your search.'
                      : 'Run grounded investigations and promote verified claims straight into the Wiki.'}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
                <span className="font-mono text-[11px] text-[#7E8494]">
                  JEPA priors · Web &amp; local files
                </span>
                <button
                  type="button"
                  onClick={() => selectMode('research')}
                  className="inline-flex items-center gap-1 text-[12px] font-medium text-[#ff7a3d] hover:underline focus-visible:outline-2 focus-visible:outline-accent whitespace-nowrap"
                >
                  <span>Open Research</span>
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            </div>
          </section>

          {/* Compact 4-Tile Studio Labs Launcher */}
          <section
            aria-label="Proof and Science Studios"
            className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
          >
            {(
              [
                {
                  id: 'lean' as KnowledgeMode,
                  title: 'Lean',
                  desc: 'Draft theorems, run CEGIS repair, and certify to Wiki',
                  icon: Wrench,
                },
                {
                  id: 'army' as KnowledgeMode,
                  title: 'Army',
                  desc: 'Zero-token proof campaigns, 3D map, and bounty queue',
                  icon: Swords,
                },
                {
                  id: 'chip' as KnowledgeMode,
                  title: 'Chip',
                  desc: 'Coupler lattices, crosstalk heatmaps, and JEPA tuning',
                  icon: Cpu,
                },
                {
                  id: 'rna' as KnowledgeMode,
                  title: 'RNA',
                  desc: 'mRNA construct design, codon optimization, and folding',
                  icon: FlaskConical,
                },
              ] as const
            ).map((studio) => {
              const Icon = studio.icon;
              return (
                <button
                  key={studio.id}
                  type="button"
                  onClick={() => selectMode(studio.id)}
                  className="group flex items-start gap-3 rounded-[14px] border border-white/[0.08] bg-[#13151A] p-3.5 text-left transition-colors hover:border-white/[0.18] hover:bg-[#171A22] focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] border border-white/[0.08] bg-[#0E1016] text-[#9BA1B0] transition-colors group-hover:border-[#ff4d00]/45 group-hover:text-[#ff6e30]">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold text-white">{studio.title}</span>
                      <ArrowRight className="h-3.5 w-3.5 text-[#6E7485] transition-transform group-hover:translate-x-0.5 group-hover:text-[#ff6e30]" />
                    </div>
                    <p className="mt-0.5 text-[11.5px] leading-snug text-[#8E93A4]">
                      {studio.desc}
                    </p>
                  </div>
                </button>
              );
            })}
          </section>
        </div>
      )}

      {/* MODE 2: KERNELS (Full-Width Direct Surface, Zero Nested Box) */}
      {mode === 'kernels' && <div className="w-full">{renderKernelsTool()}</div>}

      {/* MODE 3: WIKI / RESEARCH / LEAN / ARMY / CHIP / RNA (Full-Width Direct Surface) */}
      {mode !== 'overview' && mode !== 'kernels' && (
        <div className="w-full">{renderKnowledgeStudioTool()}</div>
      )}
    </div>
  );
});

UnifiedKnowledgeView.displayName = 'UnifiedKnowledgeView';
