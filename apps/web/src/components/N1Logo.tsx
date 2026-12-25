import Link from 'next/link';

export function N1Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" className="inline-flex items-center gap-2.5 text-[#f2ede6] hover:text-[#ff8a3d] transition-colors">
      <span className="inline-flex h-7 w-7 items-center justify-center rounded border border-[#ff8a3d]/70 bg-[#ff8a3d]/10 font-mono text-[11px] font-bold tracking-tight text-[#ff8a3d]">
        N−1
      </span>
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="text-[13px] font-bold tracking-tight uppercase">N−1 CONTROL</span>
          <span className="mt-0.5 text-[9.5px] font-medium tracking-wider text-[#f2ede6]/60 uppercase">
            Evidence Contingency
          </span>
        </span>
      )}
    </Link>
  );
}
