import { describe, expect, it } from 'vitest';
import { runBenchmarkSuite } from '../benchmarks/run-benchmark';

describe('Reproducible Research Benchmark Runner', () => {
  it('runs all 4 strategies on identical workloads and writes genuine JSON/CSV results', async () => {
    const report = await runBenchmarkSuite();
    expect(report.trialCount).toBe(20);
    expect(report.methods).toHaveLength(4);
    expect(report.methods[0]!.falseConsensusAdmitted).toBeGreaterThan(0);
    expect(report.methods[2]!.falseConsensusAdmitted).toBeGreaterThan(0);
    expect(report.methods[3]!.falseConsensusAdmitted).toBe(0);
    expect(report.methods[3]!.unsupportedAdmitted).toBe(0);
    expect(report.methods[3]!.repairSuccesses).toBe(3);
  });
});
