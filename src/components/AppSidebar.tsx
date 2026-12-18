import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Cpu,
  Loader2,
  LogIn,
  LogOut,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import { NavTab } from '../types/workbench';

interface AppSidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  isSignedIn: boolean;
  onSignOut: () => void;
  onOpenAuth: () => void;
  onOpenQpuConnect?: () => void;
  onOpenMeshSync?: () => void;
  onOpenCommandPalette?: () => void;
  onOpenJepaInspector?: () => void;
  wikiPaperCount?: number;
  syncedQpuCount?: number;
  releaseCount?: number;
  researchRunning?: boolean;
}

interface SidebarNavItem {
  id: NavTab;
  label: string;
  shortcutDigit: string;
  icon: React.ComponentType<{ className?: string }>;
  matches: (tab: NavTab) => boolean;
}

const PRIMARY_RAIL_ITEMS: SidebarNavItem[] = [
  {
    id: 'chat',
    label: 'Chat',
    shortcutDigit: '1',
    icon: MessageSquare,
    matches: (tab) => tab === 'chat',
  },
  {
    id: 'qpus',
    label: 'Compute',
    shortcutDigit: '2',
    icon: Cpu,
    matches: (tab) =>
      tab === 'qpus' || tab === 'compiler' || tab === 'mesh' || tab === 'viewport',
  },
  {
    id: 'neural',
    label: 'Verify',
    shortcutDigit: '3',
    icon: ShieldCheck,
    matches: (tab) => tab === 'neural' || tab === 'audit' || tab === 'releases',
  },
  {
    id: 'overview',
    label: 'Knowledge',
    shortcutDigit: '4',
    icon: BookOpen,
    matches: (tab) => tab === 'overview' || tab === 'research' || tab === 'kernels',
  },
];

const SIDEBAR_PREF_KEY = 'workbench_sidebar_expanded_v1';

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"]'));
}

export const AppSidebar: React.FC<AppSidebarProps> = ({
  activeTab,
  onSelectTab,
  isSignedIn,
  onSignOut,
  onOpenAuth,
  wikiPaperCount,
  syncedQpuCount,
  researchRunning = false,
}) => {
  const [dockHidden, setDockHidden] = useState(false);
  const [expanded, setExpanded] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(SIDEBAR_PREF_KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_PREF_KEY, expanded ? '1' : '0');
    } catch {
      // ignore storage quota errors
    }
  }, [expanded]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableElement(e.target)) return;

      if (e.key === '[' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setExpanded((prev) => !prev);
        return;
      }

      if (e.altKey && !e.metaKey && !e.ctrlKey) {
        const match = PRIMARY_RAIL_ITEMS.find((item) => item.shortcutDigit === e.key);
        if (match) {
          e.preventDefault();
          onSelectTab(match.id);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onSelectTab]);

  const [activeTooltip, setActiveTooltip] = useState<string | null>(null);

  useEffect(() => {
    setActiveTooltip(null);
    setDockHidden(false);
  }, [activeTab, expanded]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const lastTopByTarget = new WeakMap<EventTarget, number>();
    let rafId = 0;

    const handleScroll = (e: Event) => {
      if (window.innerWidth >= 768) return;
      const target = e.target;
      if (!target) return;

      let scrollTop = 0;
      let clientHeight = 0;
      let scrollHeight = 0;
      let trackKey: EventTarget = target;

      if (target === document || target === document.documentElement || target === window) {
        trackKey = document;
        scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
        clientHeight = window.innerHeight;
        scrollHeight = document.documentElement.scrollHeight;
      } else if (target instanceof HTMLElement) {
        if (target.closest('[role="dialog"]')) return;
        if (target.scrollHeight <= target.clientHeight + 24) return;
        scrollTop = target.scrollTop;
        clientHeight = target.clientHeight;
        scrollHeight = target.scrollHeight;
      } else {
        return;
      }

      const prevTop = lastTopByTarget.get(trackKey);
      lastTopByTarget.set(trackKey, scrollTop);
      if (prevTop === undefined) return;

      const delta = scrollTop - prevTop;
      if (Math.abs(delta) < 3) return;

      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        if (scrollTop <= 20) {
          setDockHidden(false);
        } else if (scrollTop + clientHeight >= scrollHeight - 28) {
          setDockHidden(false);
        } else if (delta > 8) {
          setDockHidden(true);
        } else if (delta < -6) {
          setDockHidden(false);
        }
      });
    };

    window.addEventListener('scroll', handleScroll, { capture: true, passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', handleScroll, { capture: true });
    };
  }, []);

  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveTooltip(null);
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, []);

  const getNumericCue = (id: NavTab): number | null => {
    if (id === 'overview' && typeof wikiPaperCount === 'number' && wikiPaperCount > 0) {
      return wikiPaperCount;
    }
    if (id === 'qpus' && typeof syncedQpuCount === 'number' && syncedQpuCount > 0) {
      return syncedQpuCount;
    }
    return null;
  };

  const tooltipBind = (id: string) => ({
    onMouseEnter: () => {
      if (!expanded) setActiveTooltip(id);
    },
    onMouseLeave: () => {
      setActiveTooltip((curr) => (curr === id ? null : curr));
    },
    onFocus: (e: React.FocusEvent<HTMLButtonElement>) => {
      if (!expanded && e.currentTarget.matches(':focus-visible')) {
        setActiveTooltip(id);
      }
    },
    onBlur: () => {
      setActiveTooltip((curr) => (curr === id ? null : curr));
    },
  });

  return (
    <>
      {/* Desktop streamlined 4-item 1-word navigation rail */}
      <aside
        aria-label="Workspace navigation"
        onMouseLeave={() => setActiveTooltip(null)}
        className={`hidden md:flex sticky top-12 z-40 h-[calc(100vh-48px)] shrink-0 flex-col justify-between border-r border-white/[0.08] bg-[#13151A]/95 py-2.5 backdrop-blur-md transition-[width] duration-150 ${
          expanded ? 'w-[208px] px-2.5' : 'w-14 items-center px-2'
        }`}
      >
        <div className="flex flex-col gap-2 overflow-visible">
          {/* Expand / Collapse rail control */}
          <div className={`flex items-center ${expanded ? 'justify-between px-1.5 pb-1' : 'justify-center pb-1'}`}>
            {expanded && (
              <span className="text-[11px] font-medium text-[#787E8F]">
                Workspace
              </span>
            )}
            <div className="relative flex items-center">
              <button
                type="button"
                {...tooltipBind('toggle_sidebar')}
                onClick={(e) => {
                  setActiveTooltip(null);
                  e.currentTarget.blur();
                  setExpanded((v) => !v);
                }}
                aria-label={expanded ? 'Collapse sidebar ([)' : 'Expand sidebar ([)'}
                aria-expanded={expanded}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#8C919F] transition-colors duration-150 hover:bg-white/[0.07] hover:text-white focus-visible:outline-2 focus-visible:outline-accent"
              >
                {expanded ? (
                  <PanelLeftClose className="h-4 w-4" />
                ) : (
                  <PanelLeftOpen className="h-4 w-4" />
                )}
              </button>
              {!expanded && activeTooltip === 'toggle_sidebar' && (
                <span
                  role="tooltip"
                  className="pointer-events-none absolute left-[50px] z-50 flex items-center gap-2 whitespace-nowrap rounded-md border border-white/[0.14] bg-[#181B23] px-2.5 py-1.5 text-[11.5px] font-medium text-white shadow-2xl"
                >
                  <span>Expand</span>
                  <span className="font-mono text-[10px] text-[#8C919F]">[</span>
                </span>
              )}
            </div>
          </div>

          <nav className="flex flex-col gap-1">
            {PRIMARY_RAIL_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = item.matches(activeTab);
              const numericCue = getNumericCue(item.id);
              const showResearchSpinner = item.id === 'overview' && researchRunning;

              return (
                <div
                  key={item.id}
                  className={`relative flex items-center ${expanded ? 'w-full' : 'justify-center'}`}
                >
                  {active && (
                    <span
                      className={`absolute h-5 w-[2.5px] rounded-r bg-[#ff4d00] ${
                        expanded ? '-left-2.5' : '-left-2'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                  <button
                    type="button"
                    {...tooltipBind(item.id)}
                    onClick={(e) => {
                      setActiveTooltip(null);
                      e.currentTarget.blur();
                      onSelectTab(item.id);
                    }}
                    aria-label={`${item.label} (Alt+${item.shortcutDigit})`}
                    aria-current={active ? 'page' : undefined}
                    className={`flex items-center rounded-lg transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-accent ${
                      expanded
                        ? 'h-9 w-full justify-between px-2.5 text-left'
                        : 'h-10 w-10 justify-center'
                    } ${
                      active
                        ? 'bg-white/[0.09] text-white'
                        : 'text-[#8C919F] hover:bg-white/[0.06] hover:text-white'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      {showResearchSpinner && !expanded ? (
                        <Loader2 className="h-[18px] w-[18px] shrink-0 animate-spin text-[#ff6e30]" />
                      ) : (
                        <Icon
                          className={`h-[18px] w-[18px] shrink-0 ${
                            active ? 'text-[#ff6e30]' : ''
                          }`}
                        />
                      )}
                      {expanded && (
                        <span className="truncate whitespace-nowrap text-[13px] font-medium">
                          {item.label}
                        </span>
                      )}
                    </span>

                    {expanded && (
                      <span className="ml-2 flex shrink-0 items-center gap-1.5 font-mono text-[10.5px] tabular-nums text-[#7C8293]">
                        {showResearchSpinner && (
                          <Loader2
                            className="h-3 w-3 animate-spin text-[#ff6e30]"
                            aria-label="Research running"
                          />
                        )}
                        {numericCue !== null && (
                          <span className={active ? 'text-[#ff6e30]' : 'text-[#A6ACBC]'}>
                            {numericCue}
                          </span>
                        )}
                        <span className="text-[#5E6475]">⌥{item.shortcutDigit}</span>
                      </span>
                    )}
                  </button>

                  {!expanded && activeTooltip === item.id && (
                    <span
                      role="tooltip"
                      className="pointer-events-none absolute left-[50px] z-50 flex items-center gap-2 whitespace-nowrap rounded-md border border-white/[0.14] bg-[#181B23] px-2.5 py-1.5 text-[11.5px] font-medium text-white shadow-2xl"
                    >
                      <span>{item.label}</span>
                      {numericCue !== null && (
                        <span className="font-mono text-[10.5px] tabular-nums text-[#ff7a3d]">
                          · {numericCue}
                        </span>
                      )}
                      <span className="font-mono text-[10px] text-[#8C919F]">
                        Alt+{item.shortcutDigit}
                      </span>
                    </span>
                  )}
                </div>
              );
            })}
          </nav>
        </div>

        {/* Footer account & auth actions (1-word labels) */}
        <div
          className={`flex flex-col gap-1 border-t border-white/[0.08] pt-2.5 ${
            expanded ? 'w-full' : 'items-center'
          }`}
        >
          {isSignedIn ? (
            <>
              <div className={`relative flex items-center ${expanded ? 'w-full' : 'justify-center'}`}>
                {activeTab === 'account' && (
                  <span
                    className={`absolute h-5 w-[2.5px] rounded-r bg-[#ff4d00] ${
                      expanded ? '-left-2.5' : '-left-2'
                    }`}
                    aria-hidden="true"
                  />
                )}
                <button
                  type="button"
                  {...tooltipBind('account')}
                  onClick={(e) => {
                    setActiveTooltip(null);
                    e.currentTarget.blur();
                    onSelectTab('account');
                  }}
                  aria-label="Account"
                  aria-current={activeTab === 'account' ? 'page' : undefined}
                  className={`flex items-center rounded-lg transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-accent ${
                    expanded
                      ? 'h-9 w-full gap-2.5 px-2.5 text-left'
                      : 'h-10 w-10 justify-center'
                  } ${
                    activeTab === 'account'
                      ? 'bg-white/[0.09] text-white'
                      : 'text-[#8C919F] hover:bg-white/[0.06] hover:text-white'
                  }`}
                >
                  <Settings
                    className={`h-[18px] w-[18px] shrink-0 ${
                      activeTab === 'account' ? 'text-[#ff6e30]' : ''
                    }`}
                  />
                  {expanded && (
                    <span className="truncate whitespace-nowrap text-[13px] font-medium">
                      Account
                    </span>
                  )}
                </button>
                {!expanded && activeTooltip === 'account' && (
                  <span
                    role="tooltip"
                    className="pointer-events-none absolute left-[50px] z-50 whitespace-nowrap rounded-md border border-white/[0.14] bg-[#181B23] px-2.5 py-1.5 text-[11.5px] font-medium text-white shadow-2xl"
                  >
                    Account
                  </span>
                )}
              </div>

              <div className={`relative flex items-center ${expanded ? 'w-full' : 'justify-center'}`}>
                <button
                  type="button"
                  {...tooltipBind('signout')}
                  onClick={(e) => {
                    setActiveTooltip(null);
                    e.currentTarget.blur();
                    onSignOut();
                  }}
                  aria-label="Logout"
                  className={`flex items-center rounded-lg text-[#8C919F] transition-colors duration-150 hover:bg-white/[0.06] hover:text-rose-300 focus-visible:outline-2 focus-visible:outline-accent ${
                    expanded
                      ? 'h-9 w-full gap-2.5 px-2.5 text-left'
                      : 'h-10 w-10 justify-center'
                  }`}
                >
                  <LogOut className="h-[17px] w-[17px] shrink-0" />
                  {expanded && (
                    <span className="truncate whitespace-nowrap text-[13px] font-medium">
                      Logout
                    </span>
                  )}
                </button>
                {!expanded && activeTooltip === 'signout' && (
                  <span
                    role="tooltip"
                    className="pointer-events-none absolute left-[50px] z-50 whitespace-nowrap rounded-md border border-white/[0.14] bg-[#181B23] px-2.5 py-1.5 text-[11.5px] font-medium text-white shadow-2xl"
                  >
                    Logout
                  </span>
                )}
              </div>
            </>
          ) : (
            <div className={`relative flex items-center ${expanded ? 'w-full' : 'justify-center'}`}>
              <button
                type="button"
                {...tooltipBind('signin')}
                onClick={(e) => {
                  setActiveTooltip(null);
                  e.currentTarget.blur();
                  onOpenAuth();
                }}
                aria-label="Login"
                className={`flex items-center rounded-lg text-[#ff7a3d] transition-colors duration-150 hover:bg-white/[0.06] hover:text-white focus-visible:outline-2 focus-visible:outline-accent ${
                  expanded
                    ? 'h-9 w-full gap-2.5 px-2.5 text-left'
                    : 'h-10 w-10 justify-center'
                }`}
              >
                <LogIn className="h-[17px] w-[17px] shrink-0" />
                {expanded && (
                  <span className="truncate whitespace-nowrap text-[13px] font-medium">
                    Login
                  </span>
                )}
              </button>
              {!expanded && activeTooltip === 'signin' && (
                <span
                  role="tooltip"
                  className="pointer-events-none absolute left-[50px] z-50 whitespace-nowrap rounded-md border border-white/[0.14] bg-[#181B23] px-2.5 py-1.5 text-[11.5px] font-medium text-white shadow-2xl"
                >
                  Login
                </span>
              )}
            </div>
          )}
        </div>
      </aside>

      {/* Mobile 4-tab dock with all 4 primary 1-word views */}
      <div
        className={`fixed inset-x-3 bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-40 mx-auto max-w-[440px] md:hidden transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform ${
          dockHidden
            ? 'translate-y-[calc(100%+24px)] opacity-0 pointer-events-none'
            : 'translate-y-0 opacity-100'
        }`}
      >
        <nav
          aria-label="Mobile workspace navigation"
          className="wb-mobile-dock relative grid h-[52px] grid-cols-4 items-center gap-1 overflow-hidden rounded-[14px] p-1"
        >
          {PRIMARY_RAIL_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = item.matches(activeTab);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
                className={`relative flex h-full min-h-[44px] flex-col items-center justify-center gap-[3px] rounded-[10px] px-1 transition-colors duration-150 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-accent ${
                  active
                    ? 'wb-mobile-dock-tab--active text-[#F4F5F7]'
                    : 'text-[#878D9E] hover:bg-white/[0.04] hover:text-[#E4E5E9]'
                }`}
              >
                <Icon className={`h-[17px] w-[17px] ${active ? 'text-[#ff6e30]' : ''}`} />
                <span
                  className={`whitespace-nowrap text-[10px] leading-none ${
                    active ? 'font-semibold text-[#F4F5F7]' : 'font-medium'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>
      </div>
    </>
  );
};
