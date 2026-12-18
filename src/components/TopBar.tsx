import React, { memo } from 'react';
import { Cpu, Settings } from 'lucide-react';
import { NavTab, UserProfileDoc } from '../types/workbench';
import { formatPricePerShot, useActiveJepaMesh } from '../store/activeJepaMeshStore';
import { WorkBenchWordmark } from './WorkBenchLogo';

interface TopBarProps {
  onSelectTab: (tab: NavTab) => void;
  hasConnectedQpu: boolean;
  connectedQpuCount: number;
  totalFleetQubits?: number;
  onOpenQpuConnect: () => void;
  onOpenMeshSync: () => void;
  userProfile: UserProfileDoc | null;
  authReady: boolean;
  onOpenAuth: (mode: 'signin' | 'signup') => void;
  onSignOut: () => void;
  onOpenPricing: () => void;
  onOpenAgentArmy?: () => void;
  centerSlot?: React.ReactNode;
}

export const TopBar: React.FC<TopBarProps> = memo(({
  onSelectTab,
  connectedQpuCount,
  totalFleetQubits,
  userProfile,
  authReady,
  onOpenAuth,
}) => {
  const { quote, isRunning } = useActiveJepaMesh();
  const displayQpus = connectedQpuCount > 0 ? connectedQpuCount : quote.nodes.length;
  const displayQubits =
    typeof totalFleetQubits === 'number' && totalFleetQubits > 0
      ? totalFleetQubits
      : quote.totalPhysicalQubits;
  const perShotLabel = formatPricePerShot(quote.blendedPricePerShotUsd);

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#13151A]/95 backdrop-blur-xl">
      <div className="flex h-12 w-full items-center justify-between gap-4 px-3 sm:px-5">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('chat')}
          className="flex min-h-[36px] shrink-0 items-center text-left transition-opacity duration-150 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-accent whitespace-nowrap"
        >
          <WorkBenchWordmark heightClass="h-[26px] min-[390px]:h-[28px] sm:h-[32px]" />
        </button>

        {/* Zone 2: Live JEPA Mesh & Price-per-Shot Status */}
        <button
          type="button"
          onClick={() => onSelectTab('qpus')}
          title="Open Compute — manage JEPA mesh and price per shot"
          className="flex min-w-0 items-center gap-2 rounded-[10px] border border-white/[0.08] bg-[#0E1016] px-2.5 py-1.5 text-[11.5px] sm:text-[12px] text-[#D8DCE6] transition-colors duration-150 hover:border-white/[0.18] hover:bg-[#181B23] hover:text-white focus-visible:outline-2 focus-visible:outline-accent whitespace-nowrap"
        >
          <Cpu className={`h-3.5 w-3.5 shrink-0 ${isRunning ? 'text-emerald-400' : 'text-[#ff6e30]'}`} />
          <span className="truncate font-mono tabular-nums">
            <span className="text-white font-medium">
              {displayQpus} {displayQpus === 1 ? 'QPU' : 'QPUs'}
            </span>
            <span className="hidden sm:inline text-[#6E7485]" aria-hidden="true">
              {' '}·{' '}
            </span>
            <span className="hidden sm:inline text-[#A6ACBC]">
              {displayQubits.toLocaleString('en-US')}Q
            </span>
            <span className="text-[#6E7485]" aria-hidden="true">
              {' '}·{' '}
            </span>
            <span className="text-emerald-300 font-medium">{perShotLabel}/shot</span>
          </span>
        </button>

        {/* Zone 3: Account */}
        <div className="flex shrink-0 items-center">
          {!authReady ? (
            <span className="px-2 font-mono text-[11px] text-[#6B7080]">...</span>
          ) : userProfile ? (
            <button
              type="button"
              onClick={() => onSelectTab('account')}
              className="flex min-h-[38px] sm:min-h-0 items-center gap-2 rounded-[10px] border border-white/[0.1] bg-[#0E1016] px-2.5 py-1.5 sm:py-1 transition-colors duration-150 hover:border-white/[0.2] hover:bg-[#181B23] focus-visible:outline-2 focus-visible:outline-accent whitespace-nowrap shrink-0"
              title="Open Account & Settings"
            >
              {userProfile.photoUrl && /^https?:\/\//i.test(userProfile.photoUrl) ? (
                <img
                  src={userProfile.photoUrl}
                  alt={userProfile.displayName}
                  className="h-5 w-5 rounded-full object-cover ring-1 ring-white/15"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#1F232E] text-[10px] font-semibold text-white">
                  {userProfile.displayName.charAt(0).toUpperCase()}
                </span>
              )}
              <span className="hidden sm:inline max-w-[120px] truncate text-[12px] font-medium text-white">
                {userProfile.displayName}
              </span>
              <Settings className="h-3.5 w-3.5 text-[#8E93A4]" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onOpenAuth('signin')}
              className="flex min-h-[38px] sm:min-h-0 items-center rounded-[10px] border border-white/[0.12] bg-[#181B23] px-3.5 py-1.5 text-[12px] font-semibold text-white whitespace-nowrap shrink-0 transition-colors duration-150 hover:border-[#ff4d00]/60 hover:bg-[#ff4d00] focus-visible:outline-2 focus-visible:outline-accent"
            >
              Sign in
            </button>
          )}
        </div>
      </div>
    </header>
  );
});

TopBar.displayName = 'TopBar';
