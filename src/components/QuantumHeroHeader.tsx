import React from 'react';

export type QuantumHeroAccent = 'copper' | 'cyan' | 'emerald' | 'slate';

interface QuantumHeroHeaderProps {
  meta?: React.ReactNode;
  title: string;
  subtitle: string;
  actions?: React.ReactNode;
  footer?: React.ReactNode;
  extra?: React.ReactNode;
  accent?: QuantumHeroAccent;
}

/**
 * Clean, calm obsidian-navy stage header shared across studio tools.
 * Uses wrap-safe flex geometry so action buttons never crush the title column.
 */
export const QuantumHeroHeader: React.FC<QuantumHeroHeaderProps> = ({
  meta,
  title,
  subtitle,
  actions,
  footer,
  extra,
}) => {
  return (
    <header className="rounded-[14px] border border-white/[0.08] bg-[#13151A] px-4 py-3.5 sm:px-5 sm:py-4">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-[220px] flex-1 space-y-1">
          {meta && (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px] tabular-nums text-[#8E93A4]">
              {meta}
            </div>
          )}

          <h2 className="font-display text-[18px] sm:text-[21px] leading-snug font-semibold tracking-tight text-white text-balance">
            {title}
          </h2>

          {subtitle && (
            <p className="max-w-2xl text-[12.5px] sm:text-[13px] leading-relaxed text-[#8E93A4]">
              {subtitle}
            </p>
          )}
        </div>

        {actions && (
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {actions}
          </div>
        )}
      </div>

      {footer && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 border-t border-white/[0.06] pt-3">
          {footer}
        </div>
      )}

      {extra && <div className="mt-3">{extra}</div>}
    </header>
  );
};
