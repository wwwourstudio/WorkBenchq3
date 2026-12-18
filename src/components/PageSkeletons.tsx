import React from 'react';

export type PageSkeletonVariant =
  | 'qpus'
  | 'compiler'
  | 'mesh'
  | 'viewport'
  | 'knowledge'
  | 'kernels'
  | 'neural'
  | 'audit'
  | 'releases'
  | 'account'
  | 'research'
  | 'architect'
  | 'sweeps'
  | 'default';

interface PageSkeletonProps {
  variant?: PageSkeletonVariant;
  /** True when rendered inside a collapsed/expanded Under-the-Hood inspector panel */
  inStudioShell?: boolean;
}

const Bone: React.FC<{ className?: string; subtle?: boolean }> = ({
  className = '',
  subtle = false,
}) => (
  <div
    aria-hidden="true"
    className={`${subtle ? 'wb-skeleton-bone--subtle' : 'wb-skeleton-bone'} rounded-md ${className}`}
  />
);

/** Compact single-panel skeleton for lazy-loaded Under-the-Hood drawers */
const InspectorDrawerSkeleton: React.FC<{ label: string }> = ({ label }) => (
  <div role="status" aria-label={`Loading ${label} inspector`} className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <Bone className="h-5 w-44" />
      <div className="flex items-center gap-2">
        <Bone className="h-8 w-24 rounded-lg" subtle />
        <Bone className="h-8 w-24 rounded-lg" />
      </div>
    </div>
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div className="wb-skeleton-surface p-4 space-y-3 lg:col-span-7">
        <Bone className="h-4 w-36" />
        <div className="wb-skeleton-well h-56 w-full" />
      </div>
      <div className="wb-skeleton-surface p-4 space-y-3 lg:col-span-5">
        <Bone className="h-4 w-32" />
        <div className="wb-skeleton-well h-24 w-full" />
        <div className="wb-skeleton-well h-24 w-full" />
      </div>
    </div>
  </div>
);

export const PageSkeleton: React.FC<PageSkeletonProps> = React.memo(
  ({ variant = 'default', inStudioShell = false }) => {
    /* Inline lazy inspector inside UnifiedQuantumComputeView or UnifiedAgentsProofView */
    if (inStudioShell) {
      return <InspectorDrawerSkeleton label={variant} />;
    }

    /* Unified Knowledge (Wiki + Kernels + Research): Header + Search + 3-Card Grid + Tools Bar */
    if (variant === 'knowledge' || variant === 'kernels') {
      return (
        <div
          role="status"
          aria-label="Loading Knowledge"
          className="mx-auto w-full max-w-[1360px] space-y-5 px-3 py-4 sm:px-6 sm:py-6"
        >
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-2">
              <Bone className="h-7 w-36" />
              <Bone className="h-3.5 w-72 max-w-full" subtle />
            </div>
            <div className="flex items-center gap-2">
              <Bone className="h-9 w-28 rounded-[10px]" subtle />
              <Bone className="h-9 w-36 rounded-[10px]" />
            </div>
          </div>

          <div className="wb-skeleton-surface flex flex-col gap-2 p-3 sm:flex-row">
            <Bone className="h-10 flex-1 rounded-[10px]" subtle />
            <Bone className="h-10 w-28 rounded-[10px]" />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="wb-skeleton-surface flex flex-col justify-between p-4 space-y-4">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <Bone className="h-4 w-24" />
                    <Bone className="h-3 w-20" subtle />
                  </div>
                  <div className="wb-skeleton-well h-9 w-full" />
                  <div className="wb-skeleton-well h-9 w-full" />
                  <div className="wb-skeleton-well h-9 w-full" />
                </div>
                <div className="flex items-center justify-between border-t border-white/[0.06] pt-3">
                  <Bone className="h-3 w-20" subtle />
                  <Bone className="h-3.5 w-24" />
                </div>
              </div>
            ))}
          </div>

          <div className="wb-skeleton-surface flex items-center justify-between px-4 py-3.5">
            <Bone className="h-4 w-48" subtle />
            <Bone className="h-8 w-44 rounded-[8px]" subtle />
          </div>
        </div>
      );
    }

    /* Unified Quantum Compute: Header + AI Mesh Builder + 4 KPI Cards + Price-per-Shot Table */
    if (
      variant === 'qpus' ||
      variant === 'compiler' ||
      variant === 'mesh' ||
      variant === 'viewport'
    ) {
      return (
        <div
          role="status"
          aria-label="Loading Quantum Compute"
          className="mx-auto w-full max-w-[1360px] space-y-5 px-3 py-4 sm:px-6 sm:py-6"
        >
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-2">
              <Bone className="h-7 w-44" />
              <Bone className="h-3.5 w-80 max-w-full" subtle />
            </div>
            <div className="flex items-center gap-2">
              <Bone className="h-9 w-28 rounded-[10px]" subtle />
              <Bone className="h-9 w-24 rounded-[10px]" subtle />
              <Bone className="h-9 w-24 rounded-[10px]" subtle />
            </div>
          </div>

          {/* AI Mesh Builder Bar */}
          <div className="wb-skeleton-surface p-4 space-y-3.5">
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <Bone className="h-10 flex-1 rounded-[10px]" subtle />
              <Bone className="h-10 w-28 rounded-[10px]" subtle />
              <Bone className="h-10 w-36 rounded-[10px]" />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-white/[0.06] pt-3">
              <div className="flex items-center gap-2">
                <Bone className="h-7 w-20 rounded-[8px]" subtle />
                <Bone className="h-7 w-24 rounded-[8px]" subtle />
                <Bone className="h-7 w-20 rounded-[8px]" subtle />
              </div>
              <div className="flex items-center gap-2">
                <Bone className="h-8 w-44 rounded-[8px]" subtle />
                <Bone className="h-8 w-28 rounded-[8px]" subtle />
              </div>
            </div>
          </div>

          {/* 4-Column Tabular KPI Strip */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="wb-skeleton-surface p-4 space-y-2">
                <Bone className="h-3 w-24" subtle />
                <Bone className="h-7 w-32" />
                <Bone className="h-3 w-36" subtle />
              </div>
            ))}
          </div>

          {/* Mesh Nodes & Price-per-Shot Table */}
          <div className="wb-skeleton-surface overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] px-4 py-3">
              <div className="space-y-1.5">
                <Bone className="h-4 w-44" />
                <Bone className="h-3 w-64 max-w-full" subtle />
              </div>
              <div className="flex items-center gap-2">
                <Bone className="h-8 w-40 rounded-[8px]" subtle />
                <Bone className="h-8 w-32 rounded-[8px]" subtle />
              </div>
            </div>
            <div className="divide-y divide-white/[0.06]">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex items-center justify-between gap-4 px-4 py-3.5">
                  <div className="space-y-1.5 flex-1">
                    <Bone className="h-3.5 w-44" />
                    <Bone className="h-2.5 w-56 max-w-full" subtle />
                  </div>
                  <Bone className="hidden sm:block h-3.5 w-14" subtle />
                  <Bone className="hidden md:block h-3.5 w-16" subtle />
                  <Bone className="h-3.5 w-20" />
                  <Bone className="h-7 w-20 rounded-[8px]" subtle />
                </div>
              ))}
            </div>
          </div>
        </div>
      );
    }

    /* Unified Agents & Proof: Header + 3-Card Overview + Under the Hood Bar */
    if (variant === 'neural' || variant === 'audit' || variant === 'releases') {
      return (
        <div
          role="status"
          aria-label="Loading Agents and Proof"
          className="mx-auto w-full max-w-[1360px] space-y-5 px-3 py-4 sm:px-6 sm:py-6"
        >
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-2">
              <Bone className="h-7 w-40" />
              <Bone className="h-3.5 w-80 max-w-full" subtle />
            </div>
            <div className="flex items-center gap-2">
              <Bone className="h-9 w-28 rounded-[10px]" subtle />
              <Bone className="h-9 w-36 rounded-[10px]" subtle />
              <Bone className="h-9 w-40 rounded-[10px]" />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="wb-skeleton-surface flex flex-col justify-between p-5 space-y-4">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Bone className="h-4 w-32" />
                    <Bone className="h-3 w-16" subtle />
                  </div>
                  <Bone className="h-8 w-28" />
                  <Bone className="h-3 w-48" subtle />
                </div>
                <div className="flex items-center gap-2 border-t border-white/[0.06] pt-3">
                  <Bone className="h-8 w-28 rounded-[8px]" subtle />
                  <Bone className="h-8 w-24 rounded-[8px]" subtle />
                </div>
              </div>
            ))}
          </div>

          <div className="wb-skeleton-surface flex items-center justify-between px-4 py-3.5">
            <Bone className="h-4 w-56" subtle />
            <Bone className="h-8 w-36 rounded-[8px]" subtle />
          </div>
        </div>
      );
    }

    /* Account / Default fallback */
    return (
      <div
        role="status"
        aria-label={`Loading ${variant} view`}
        className="mx-auto w-full max-w-[1360px] space-y-5 px-3 py-4 sm:px-6 sm:py-6"
      >
        <div className="space-y-2">
          <Bone className="h-7 w-44" />
          <Bone className="h-3.5 w-72 max-w-full" subtle />
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="wb-skeleton-surface p-4 space-y-3 lg:col-span-5">
            <Bone className="h-4 w-32" />
            <div className="wb-skeleton-well h-40 w-full" />
            <Bone className="h-9 w-full rounded-lg" />
          </div>
          <div className="wb-skeleton-surface p-4 space-y-3 lg:col-span-7">
            <Bone className="h-4 w-40" />
            <div className="wb-skeleton-well h-28 w-full" />
            <div className="wb-skeleton-well h-28 w-full" />
          </div>
        </div>
      </div>
    );
  },
);

PageSkeleton.displayName = 'PageSkeleton';
