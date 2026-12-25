import { describe, expect, it } from 'vitest';
import { run120Benchmark } from '../benchmarks/dataset-100';

describe('Phase 6 & 7: 120-Scenario Reproducible Benchmark Dataset', () => {
  it('evaluates all 120 seeded scenarios across 4 baseline strategies', () => {
    const out = run120Benchmark();
    expect(out.scenarioCount).toBe(120);
    expect(out.methods).toHaveLength(4);

    const vote = out.methods[0]!;
    const prov = out.methods[1]!;
    const n1NoRepair = out.methods[2]!;
    const n1Repair = out.methods[3]!;

    // Majority voting admits all 7 unallowable categories (84/84)
    expect(vote.falseApproved).toBe(84);
    // Provenance-aware voting still admits common-cause failure domains (12/84)
    expect(prov.falseApproved).toBe(12);
    // N-1 without repair admits 0 false approvals, conservatively rejects the 12 repairable cases until repaired
    expect(n1NoRepair.falseApproved).toBe(0);
    expect(n1NoRepair.falseRejected).toBe(12);
    // N-1 with repair admits 0 false approvals, repairs all 12/12 feasible cases, rejects 0 allowable cases!
    expect(n1Repair.falseApproved).toBe(0);
    expect(n1Repair.repairsSucceeded).toBe(12);
    expect(n1Repair.falseRejected).toBe(0);
  });
});
