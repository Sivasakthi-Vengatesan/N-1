'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Code2,
  FileCheck2,
  FileCode2,
  GitBranch,
  LayoutDashboard,
  Radar,
  ScrollText,
  Settings,
  ShieldAlert,
  Sliders,
} from 'lucide-react';
import { N1Logo } from './N1Logo';
import { useN1Store } from '@/lib/store';

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const WORKSPACE_NAV: NavItem[] = [
  { href: '/overview', label: 'Overview', icon: LayoutDashboard },
  { href: '/workspace', label: 'Decision Workspace', icon: Sliders },
  { href: '/evidence', label: 'Evidence Graph', icon: GitBranch },
  { href: '/contingency', label: 'Contingency Lab', icon: ShieldAlert },
  { href: '/discovery', label: 'Agent Discovery', icon: Radar },
  { href: '/evaluation', label: 'Evaluation Lab', icon: Activity },
  { href: '/decisions', label: 'Decision Reports', icon: FileCheck2 },
];

const DEV_NAV: NavItem[] = [
  { href: '/protocol', label: 'Evidence Protocol', icon: FileCode2 },
  { href: '/verify', label: 'Public Verifier', icon: FileCheck2 },
  { href: '/developers', label: 'SDK & API Docs', icon: Code2 },
];

const SYS_NAV: NavItem[] = [
  { href: '/audit', label: 'Audit Log', icon: ScrollText },
  { href: '/settings', label: 'Settings', icon: Settings },
];

export function AppSidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}) {
  const pathname = usePathname();
  const { providerConfig } = useN1Store();

  const statusMeta =
    providerConfig.status === 'connected'
      ? { dot: 'bg-[#4ade80]', text: 'Connected', sub: providerConfig.provider }
      : providerConfig.status === 'testing'
        ? { dot: 'bg-[#60a5fa]', text: 'Testing…', sub: providerConfig.provider }
        : providerConfig.status === 'error'
          ? { dot: 'bg-[#f87171]', text: 'Connection error', sub: providerConfig.provider }
          : { dot: 'bg-[#78716c]', text: 'Not configured', sub: 'Deterministic mode' };

  const renderSection = (title: string, items: NavItem[]) => (
    <div className="mb-5">
      {!collapsed && (
        <div className="mb-1.5 px-2.5 text-[10px] font-semibold tracking-wider text-[#f2ede6]/42">
          {title}
        </div>
      )}
      <ul className="space-y-0.5">
        {items.map((item) => {
          const active =
            pathname === item.href ||
            (item.href === '/decisions' && pathname.startsWith('/decisions/'));
          const Icon = item.icon;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                onClick={onCloseMobile}
                title={collapsed ? item.label : undefined}
                aria-current={active ? 'page' : undefined}
                className={`flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors ${active
                  ? 'bg-[#ff8a3d]/15 text-[#ff8a3d]'
                  : 'text-[#f2ede6]/80 hover:bg-[#1f1d1a] hover:text-[#f2ede6]'
                  } ${collapsed ? 'justify-center' : ''}`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${active ? 'text-[#ff8a3d]' : 'text-[#f2ede6]/62'}`}
                />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );

  const inner = (
    <aside
      aria-label="Primary application navigation"
      className={`flex h-full flex-col border-r border-[#f2ede6]/16 bg-[#161514] transition-all ${collapsed ? 'w-[60px]' : 'w-[236px]'
        }`}
    >
      <div className="flex h-12 items-center justify-between border-b border-[#f2ede6]/16 px-3">
        <N1Logo compact={collapsed} />
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden rounded p-1 text-[#f2ede6]/62 hover:bg-[#1f1d1a] hover:text-[#f2ede6] lg:inline-flex"
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-4">
        {renderSection('WORKSPACE', WORKSPACE_NAV)}
        {renderSection('DEVELOPERS', DEV_NAV)}
        {renderSection('SYSTEM', SYS_NAV)}
      </nav>

      <div className="border-t border-[#f2ede6]/16 p-2.5">
        <Link
          href="/settings"
          onClick={onCloseMobile}
          className={`flex items-center gap-2.5 rounded-md border border-[#f2ede6]/16 bg-[#101010] px-2.5 py-2 hover:bg-[#1f1d1a] ${collapsed ? 'justify-center' : ''
            }`}
        >
          <span className={`h-2 w-2 shrink-0 rounded-full ${statusMeta.dot}`} aria-hidden="true" />
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between">
                <span className="truncate text-[11px] font-medium text-[#f2ede6]">
                  {statusMeta.text}
                </span>
                <Activity className="h-3 w-3 text-[#f2ede6]/42" aria-hidden="true" />
              </div>
              <div className="truncate font-mono text-[10px] text-[#f2ede6]/62">{statusMeta.sub}</div>
            </div>
          )}
        </Link>
        {!collapsed && (
          <Link
            href="/developers"
            className="mt-2 flex items-center gap-1.5 px-1 text-[11px] text-[#f2ede6]/62 hover:text-[#f2ede6]"
          >
            <BookOpen className="h-3 w-3" aria-hidden="true" />
            <span>Open Agentic Web MVP 0.3</span>
          </Link>
        )}
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden h-screen shrink-0 lg:sticky lg:top-0 lg:block">{inner}</div>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/65"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{inner}</div>
        </div>
      )}
    </>
  );
}
