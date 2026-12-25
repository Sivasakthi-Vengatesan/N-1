export function N1Logo({ compact = false }: { compact?: boolean }) {
  return (
    <a href={(process.env.NEXT_PUBLIC_PAGES_BASE || "") + "/"} className="inline-flex items-center gap-2.5 text-[#f2ede6] hover:text-[#ff8a3d] transition-colors">
      <span className="inline-flex h-7 w-7 items-center justify-center rounded border border-[#ff8a3d]/70 bg-[#ff8a3d]/10 font-mono text-[11px] font-semibold tracking-tight text-[#ff8a3d]">
        N−1
      </span>
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="text-[13px] font-semibold tracking-tight">N−1 Control</span>
          <span className="mt-0.5 text-[11px] font-normal text-[#f2ede6]/60">
            Evidence Contingency
          </span>
        </span>
      )}
    </a>
  );
}
