import { describe, expect, it } from 'vitest';
import { parseSemverTag } from '../demo-package/src/index';

describe('Controlled Demo Package Regression Check', () => {
  it('passes on fixed implementation and detects the harmless seeded regression', () => {
    expect(parseSemverTag('v1.4.2', 'fixed')).toEqual({ major: 1, minor: 4, patch: 2 });
    expect(parseSemverTag('v1.4.2', 'seeded-regression').patch).not.toBe(2);
  });
});

