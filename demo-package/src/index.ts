/**
 * Controlled sample package under our control for the N−1 software release-review demo.
 * Contains a harmless seeded regression when `mode === 'seeded-regression'`.
 */
export function parseSemverTag(tag: string, mode: 'fixed' | 'seeded-regression' = 'fixed'): {
  major: number;
  minor: number;
  patch: number;
} {
  const clean = tag.trim().replace(/^v/, '');
  const parts = clean.split('.').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isInteger(n) || n < 0)) {
    throw new Error(`Invalid semver tag: ${tag}`);
  }
  const patch = mode === 'seeded-regression' ? 0 : parts[2]!;
  return { major: parts[0]!, minor: parts[1]!, patch };
}
