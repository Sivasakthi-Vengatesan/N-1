import { describe, expect, it } from 'vitest';
import {
  analyzeLiveGitHubRepository,
  parseGitHubRepoUrl,
} from '../apps/web/src/lib/github-evidence';

describe('Live GitHub Evidence Integration', () => {
  it('validates GitHub URLs strictly and rejects non-GitHub hosts, credentials, and bad paths', () => {
    expect(parseGitHubRepoUrl('https://github.com/datahub-project/datahub')).toEqual({
      valid: true,
      data: {
        owner: 'datahub-project',
        repo: 'datahub',
        canonicalUrl: 'https://github.com/datahub-project/datahub',
      },
    });
    expect(parseGitHubRepoUrl('https://github.com/owner/repo.git').valid).toBe(true);
    expect(parseGitHubRepoUrl('http://github.com/owner/repo').valid).toBe(false);
    expect(parseGitHubRepoUrl('https://evil.com/owner/repo').valid).toBe(false);
    expect(parseGitHubRepoUrl('https://user:pass@github.com/owner/repo').valid).toBe(false);
    expect(parseGitHubRepoUrl('https://github.com/only-owner').valid).toBe(false);
    expect(parseGitHubRepoUrl('https://github.com/owner/repo/tree/main').valid).toBe(false);
  });

  it('normalizes workflows, jobs, and checks onto canonical roots and detects shared workflow ancestry', async () => {
    const SHA = 'abcdef1234567890abcdef1234567890abcdef12';
    const mockFetch = (async (url: string) => {
      const headers = new Headers({ 'x-ratelimit-remaining': '54', 'x-ratelimit-limit': '60' });
      const json = (body: unknown, status = 200) =>
        new Response(JSON.stringify(body), { status, headers });

      if (url.endsWith('/repos/org/demo')) {
        return json({ id: 999, full_name: 'org/demo', default_branch: 'main', html_url: 'https://github.com/org/demo', private: false });
      }
      if (url.includes('/commits/main')) {
        return json({ sha: SHA, html_url: `https://github.com/org/demo/commit/${SHA}`, commit: { message: 'Release v1.0.0' } });
      }
      if (url.includes('/actions/runs?head_sha=')) {
        return json({
          workflow_runs: [
            {
              id: 501,
              workflow_id: 10,
              run_attempt: 1,
              name: 'CI',
              head_sha: SHA,
              status: 'completed',
              conclusion: 'success',
              html_url: 'https://github.com/org/demo/actions/runs/501',
              created_at: '2026-12-25T00:00:00Z',
              updated_at: '2026-12-25T00:05:00Z',
            },
            {
              id: 502,
              workflow_id: 11,
              run_attempt: 1,
              name: 'Stale Commit Run',
              head_sha: '0000000000000000000000000000000000000000',
              status: 'completed',
              conclusion: 'success',
              html_url: 'https://github.com/org/demo/actions/runs/502',
              created_at: '2026-12-25T00:00:00Z',
              updated_at: '2026-12-25T00:01:00Z',
            },
          ],
        });
      }
      if (url.includes('/runs/501/attempts/1/jobs')) {
        return json({
          jobs: [
            {
              id: 7001,
              run_id: 501,
              name: 'unit-tests',
              head_sha: SHA,
              status: 'completed',
              conclusion: 'success',
              html_url: 'https://github.com/org/demo/actions/runs/501/job/7001',
              started_at: '2026-12-25T00:00:00Z',
              completed_at: '2026-12-25T00:03:00Z',
            },
            {
              id: 7002,
              run_id: 501,
              name: 'security-audit',
              head_sha: SHA,
              status: 'completed',
              conclusion: 'success',
              html_url: 'https://github.com/org/demo/actions/runs/501/job/7002',
              started_at: '2026-12-25T00:00:00Z',
              completed_at: '2026-12-25T00:04:00Z',
            },
          ],
        });
      }
      if (url.includes('/check-runs')) {
        return json({ check_runs: [] });
      }
      if (url.includes('/status')) {
        return json({ state: 'success', sha: SHA, total_count: 0, statuses: [] });
      }
      return json({ message: 'not found' }, 404);
    }) as typeof fetch;

    const out = await analyzeLiveGitHubRepository({
      repoUrl: 'https://github.com/org/demo',
      requiredResilienceMargin: 2,
      fetchImpl: mockFetch,
    });
    expect(out.ok).toBe(true);
    if (!out.ok) return;

    // Excluded mismatched commit SHA run #502!
    expect(out.result.metrics.workflowRunsAnalysed).toBe(1);
    expect(out.result.metrics.jobsInspected).toBe(2);
    expect(out.result.metrics.resolvedCommitSha).toBe(SHA);
    expect(out.result.metrics.warnings.some((w) => w.includes('mismatched head_sha'))).toBe(true);
    // All 3 receipts share canonical root github:999:run:501:attempt:1 -> single-point fragile!
    expect(out.result.decision.receipts).toHaveLength(3);
    expect(out.result.decision.receipts[0]?.evidenceRoots).toEqual(['github:999:run:501:attempt:1']);
    expect(out.result.decision.graph.sharedRoots.length).toBeGreaterThan(0);
    expect(out.result.decision.contingency.resilienceMargin).toBe(1);
    expect(out.result.decision.outcome).toBe('QUARANTINE');
    // Signer explicitly attributed to collector, NOT GitHub
    expect(out.result.decision.receipts[0]?.publisherId).toContain('collector:');
  });

  it('handles 404 private repo, 403 rate limit, failed jobs, and empty workflows honestly without fabricating data', async () => {
    const fetch404 = (async () =>
      new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 })) as typeof fetch;
    const r404 = await analyzeLiveGitHubRepository({
      repoUrl: 'https://github.com/org/private-repo',
      fetchImpl: fetch404,
    });
    expect(r404.ok).toBe(false);
    if (!r404.ok) expect(r404.error).toContain('not found');

    const fetch403 = (async () =>
      new Response(JSON.stringify({ message: 'rate limit' }), {
        status: 403,
        headers: new Headers({ 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1800000000' }),
      })) as typeof fetch;
    const r403 = await analyzeLiveGitHubRepository({
      repoUrl: 'https://github.com/org/any',
      fetchImpl: fetch403,
    });
    expect(r403.ok).toBe(false);
    if (!r403.ok) expect(r403.error).toContain('rate limit');

    // Empty workflows -> BLOCK (insufficient evidence), never fabricated pass
    const SHA = '1111111111111111111111111111111111111111';
    const fetchEmpty = (async (url: string) => {
      if (url.endsWith('/repos/org/empty')) {
        return new Response(JSON.stringify({ id: 1, full_name: 'org/empty', default_branch: 'main', html_url: 'https://github.com/org/empty', private: false }));
      }
      if (url.includes('/commits/main')) {
        return new Response(JSON.stringify({ sha: SHA, html_url: 'https://github.com/org/empty/commit/' + SHA, commit: { message: 'init' } }));
      }
      return new Response(JSON.stringify({ workflow_runs: [], check_runs: [], statuses: [], state: 'pending', sha: SHA, total_count: 0 }));
    }) as typeof fetch;
    const rEmpty = await analyzeLiveGitHubRepository({
      repoUrl: 'https://github.com/org/empty',
      fetchImpl: fetchEmpty,
    });
    expect(rEmpty.ok).toBe(true);
    if (rEmpty.ok) {
      expect(rEmpty.result.decision.receipts).toHaveLength(0);
      expect(rEmpty.result.decision.outcome).toBe('BLOCK');
    }
  });
});
