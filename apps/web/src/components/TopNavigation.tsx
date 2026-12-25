'use client';

import Link from 'next/link';
import { Menu, Plus } from 'lucide-react';
import { useN1Store } from '@/lib/store';
import { OutcomeBadge } from './StatusBadge';

export function TopNavigation({
  title,
  subtitle,
  onOpenMobileMenu,
  rightSlot,
}: {
  title: string;
  subtitle?: string;
  onOpenMobileMenu: () => void;
  rightSlot?: React.ReactNode;
}) {
  const { activeDecision } = useN1Store();

  return (
    <header className="sticky top-0 z-30 flex h-12 items-center justify-between gap-4 border-b border-[#f2ede6]/16 bg-[#101010]/95 px-4 backdrop-blur-sm lg:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="inline-flex rounded p-1.5 text-[#f2ede6]/62 hover:bg-[#1f1d1a] hover:text-[#f2ede6] lg:hidden"
        >
          <Menu className="h-4 w-4" />
        </button>
        <div className="flex min-w-0 items-baseline gap-2.5">
          <h1 className="type-card-heading truncate text-[#f2ede6]">{title}</h1>
          {subtitle && (
            <span className="hidden truncate text-[12px] text-[#f2ede6]/62 sm:inline">{subtitle}</span>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2.5">
        {activeDecision && (
          <Link
            href={`/decisions/${process.env.NEXT_PUBLIC_PAGES_BASE ? "detail/?id=" : ""}${activeDecision.id}`}
            className="hidden items-center gap-2 rounded-md border border-[#f2ede6]/16 bg-[#101010] px-2.5 py-1 text-[11px] text-[#f2ede6]/80 hover:bg-[#1f1d1a] md:inline-flex"
          >
            <span className="max-w-[180px] truncate font-medium text-[#f2ede6]">
              {activeDecision.title}
            </span>
            <OutcomeBadge outcome={activeDecision.outcome} />
          </Link>
        )}
        {rightSlot ?? (
          <Link
            href="/workspace"
            className="type-button inline-flex items-center gap-1.5 rounded-md bg-[#ff8a3d] px-2.5 py-1.5 text-[#101010] transition-colors hover:bg-[#ff9f5e]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">New Decision</span>
          </Link>
        )}
      </div>
    </header>
  );
}
