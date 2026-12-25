/**
 * Controlled demonstration library: `n1-release-fixture`
 * Three immutable release variants used strictly for scientific verification:
 *   - version-a (HEALTHY): correct discount/total calculation
 *   - version-b (HIDDEN_BUG): off-by-one boundary bug when discountPercent === 100
 *   - version-c (REPAIRED): boundary defect fixed
 */
export type FixtureVersion = 'version-a' | 'version-b' | 'version-c';

export function computeReleaseTotal(
  unitPriceCents: number,
  quantity: number,
  discountPercent: number,
  version: FixtureVersion,
): number {
  if (!Number.isInteger(unitPriceCents) || unitPriceCents < 0) {
    throw new Error('unitPriceCents must be a non-negative integer');
  }
  if (!Number.isInteger(quantity) || quantity < 0) {
    throw new Error('quantity must be a non-negative integer');
  }
  if (discountPercent < 0 || discountPercent > 100) {
    throw new Error('discountPercent must be in [0, 100]');
  }

  const subtotal = unitPriceCents * quantity;
  if (version === 'version-b' && discountPercent === 100) {
    // Intentional hidden defect: fails to apply 100% discount boundary case
    return subtotal;
  }
  return Math.round(subtotal * (1 - discountPercent / 100));
}

/** Primary CI suite (incomplete — misses the discountPercent === 100 boundary). */
export function runPrimaryCiTests(version: FixtureVersion): { passed: boolean; total: number; failed: number } {
  const cases: Array<[number, number, number, number]> = [
    [1000, 2, 0, 2000],
    [1000, 2, 10, 1800],
    [500, 3, 20, 1200],
    [250, 0, 50, 0],
  ];
  let failed = 0;
  for (const [p, q, d, expected] of cases) {
    if (computeReleaseTotal(p, q, d, version) !== expected) failed++;
  }
  return { passed: failed === 0, total: cases.length, failed };
}

/** Independently implemented peer verification suite (tests boundary conditions). */
export function runIndependentPeerTests(version: FixtureVersion): {
  passed: boolean;
  total: number;
  failed: number;
  failureDetail?: string;
} {
  const cases: Array<[number, number, number, number]> = [
    [1000, 1, 0, 1000],
    [1000, 1, 50, 500],
    [1000, 1, 100, 0],
    [0, 5, 100, 0],
  ];
  let failed = 0;
  let failureDetail: string | undefined;
  for (const [p, q, d, expected] of cases) {
    const actual = computeReleaseTotal(p, q, d, version);
    if (actual !== expected) {
      failed++;
      failureDetail = `Boundary mismatch for (${p}, ${q}, ${d}%): expected ${expected}, got ${actual}`;
    }
  }
  return { passed: failed === 0, total: cases.length, failed, failureDetail };
}
