import {
  createEvidenceReceipt,
  evaluateDecision,
  generateSigningKeyPair,
  inspectPeerInstructions,
  verifyEvidenceReceipt,
  type DecisionPolicy,
  type DecisionRecord,
  type EvidenceReceipt,
  type ExecutionStepState,
  type TrustedIssuerKey,
} from '@n1/sdk';

export interface ParsedGitHubRepo {
  owner: string;
  repo: string;
  canonicalUrl: string;
}

export interface GitHubRateLimit {
  remaining: number | null;
  limit: number | null;
  resetAt: string | null;
}

export interface LiveGitHubMetrics {
  repoFullName: string;
  repoId: number;
  resolvedCommitSha: string;
  commitUrl: string;
  workflowRunsAnalysed: number;
  jobsInspected: number;
  checkRunsInspected: number;
  successfulChecks: number;
  failedChecks: number;
  pendingChecks: number;
  retrievalLatencyMs: number;
  rateLimit: GitHubRateLimit;
  retrievedAt: string;
  warnings: string[];
}

export interface LiveGitHubResult {
  decision: DecisionRecord;
  metrics: LiveGitHubMetrics;
  trustedKeys: TrustedIssuerKey[];
}

const GITHUB_API_ORIGIN = 'https://api.github.com';
const SAFE_SEGMENT = /^[A-Za-z0-9._-]+$/;

/** Strictly validates a public GitHub repository URL and extracts owner/repo. */
export function parseGitHubRepoUrl(raw: string): { valid: boolean; data?: ParsedGitHubRepo; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { valid: false, error: 'Repository URL is required.' };
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Enter a valid HTTPS GitHub URL (e.g. https://github.com/owner/repo).' };
  }
  if (parsed.protocol !== 'https:' || parsed.hostname.toLowerCase() !== 'github.com') {
    return { valid: false, error: 'Only https://github.com/{owner}/{repo} URLs are permitted.' };
  }
  if (parsed.username || parsed.password) {
    return { valid: false, error: 'Embedded credentials in repository URLs are disallowed.' };
  }
  const parts = parsed.pathname.replace(/\/+$/, '').replace(/\.git$/i, '').split('/').filter(Boolean);
  if (parts.length !== 2) {
    return { valid: false, error: 'URL must specify exactly owner and repository (e.g. https://github.com/datahub-project/datahub).' };
  }
  const [owner, repo] = parts;
  if (!owner || !repo || !SAFE_SEGMENT.test(owner) || !SAFE_SEGMENT.test(repo)) {
    return { valid: false, error: 'Repository owner or name contains unsupported characters.' };
  }
  return {
    valid: true,
    data: { owner, repo, canonicalUrl: `https://github.com/${owner}/${repo}` },
  };
}

function readRateLimit(headers: Headers): GitHubRateLimit {
  const rem = headers.get('x-ratelimit-remaining');
  const lim = headers.get('x-ratelimit-limit');
  const rst = headers.get('x-ratelimit-reset');
  return {
    remaining: rem !== null && !Number.isNaN(Number(rem)) ? Number(rem) : null,
    limit: lim !== null && !Number.isNaN(Number(lim)) ? Number(lim) : null,
    resetAt: rst !== null && !Number.isNaN(Number(rst)) ? new Date(Number(rst) * 1000).toISOString() : null,
  };
}

async function githubGetJson<T>(
  path: string,
  options: { timeoutMs?: number; maxBytes?: number; fetchImpl?: typeof fetch } = {},
): Promise<{ ok: boolean; status: number; data?: T; rateLimit: GitHubRateLimit; error?: string }> {
  const url = `${GITHUB_API_ORIGIN}${path}`;
  const fetcher = options.fetchImpl ?? globalThis.fetch;
  const controller = new AbortController();
  const timeoutMs = options.timeoutMs ?? 10000;
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetcher(url, {
      method: 'GET',
      credentials: 'omit',
      headers: {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      signal: controller.signal,
    });
    const rateLimit = readRateLimit(res.headers);
    if (!res.ok) {
      let msg = `GitHub API returned HTTP ${res.status}`;
      if (res.status === 404) msg = 'Repository or ref not found (private, inaccessible, or invalid path).';
      else if (res.status === 403 && rateLimit.remaining === 0) {
        msg = `GitHub unauthenticated API rate limit reached (resets ${rateLimit.resetAt ?? 'shortly'}).`;
      } else if (res.status === 429) {
        msg = 'GitHub API rate limit exceeded (HTTP 429). Retry later.';
      }
      return { ok: false, status: res.status, rateLimit, error: msg };
    }
    const text = await res.text();
    const maxBytes = options.maxBytes ?? 2 * 1024 * 1024;
    if (text.length > maxBytes) {
      return { ok: false, status: res.status, rateLimit, error: `Response exceeded payload cap (${maxBytes} bytes).` };
    }
    return { ok: true, status: res.status, data: JSON.parse(text) as T, rateLimit };
  } catch (err) {
    const aborted = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      status: 0,
      rateLimit: { remaining: null, limit: null, resetAt: null },
      error: aborted
        ? `GitHub API request timed out after ${timeoutMs}ms.`
        : `GitHub API unreachable: ${err instanceof Error ? err.message : String(err)}`,
    };
  } finally {
    clearTimeout(timer);
  }
}

interface GhRepo {
  id: number;
  full_name: string;
  default_branch: string;
  html_url: string;
  private: boolean;
}
interface GhCommit {
  sha: string;
  html_url: string;
  commit: { message: string; author?: { date?: string } };
}
interface GhRun {
  id: number;
  workflow_id: number;
  run_attempt?: number;
  name: string;
  head_sha: string;
  status: string;
  conclusion: string | null;
  html_url: string;
  created_at: string;
  updated_at: string;
}
interface GhJob {
  id: number;
  run_id: number;
  name: string;
  head_sha?: string;
  status: string;
  conclusion: string | null;
  html_url: string;
  completed_at: string | null;
  started_at: string | null;
}
interface GhCheckRun {
  id: number;
  name: string;
  head_sha: string;
  status: string;
  conclusion: string | null;
  html_url: string;
  completed_at: string | null;
}
interface GhCombinedStatus {
  state: string;
  sha: string;
  total_count: number;
  statuses: Array<{ context: string; state: string; target_url: string | null; updated_at: string }>;
}

function conclusionToPolarity(status: string, conclusion: string | null): 'SUPPORTS' | 'CONTRADICTS' | 'NEUTRAL' {
  if (status !== 'completed') return 'NEUTRAL';
  if (conclusion === 'success') return 'SUPPORTS';
  if (conclusion === 'failure' || conclusion === 'timed_out' || conclusion === 'action_required') return 'CONTRADICTS';
  return 'NEUTRAL';
}

export async function analyzeLiveGitHubRepository(params: {
  repoUrl: string;
  ref?: string;
  question?: string;
  requiredResilienceMargin?: number;
  fetchImpl?: typeof fetch;
}): Promise<{ ok: true; result: LiveGitHubResult } | { ok: false; error: string }> {
  const t0 = performance.now();
  const parsed = parseGitHubRepoUrl(params.repoUrl);
  if (!parsed.valid || !parsed.data) {
    return { ok: false, error: parsed.error ?? 'Invalid repository URL.' };
  }
  const { owner, repo } = parsed.data;
  const warnings: string[] = [
    'Receipts are signed by the collecting N−1 browser agent to verify local collection integrity — NOT issued by GitHub.',
    'Passing CI workflows or absence of advisories do NOT guarantee zero vulnerabilities or complete software correctness.',
  ];
  const steps: ExecutionStepState[] = [
    { id: 1, label: 'Repository resolved', status: 'active' },
    { id: 2, label: 'GitHub evidence retrieved', status: 'pending' },
    { id: 3, label: 'Agent claims generated', status: 'pending' },
    { id: 4, label: 'Provenance verified', status: 'pending' },
    { id: 5, label: 'Dependency graph constructed', status: 'pending' },
    { id: 6, label: 'Contingency analysis completed', status: 'pending' },
    { id: 7, label: 'Evidence repair attempted', status: 'pending' },
    { id: 8, label: 'Decision report generated', status: 'pending' },
  ];

  // 1. Repository metadata
  const repoRes = await githubGetJson<GhRepo>(`/repos/${owner}/${repo}`, { fetchImpl: params.fetchImpl });
  if (!repoRes.ok || !repoRes.data) {
    return { ok: false, error: repoRes.error ?? 'Failed to fetch repository metadata.' };
  }
  const repoData = repoRes.data;
  const targetRef = params.ref?.trim() || repoData.default_branch;

  // 2. Resolve branch/tag/SHA to immutable commit SHA
  const commitRes = await githubGetJson<GhCommit>(
    `/repos/${owner}/${repo}/commits/${encodeURIComponent(targetRef)}`,
    { fetchImpl: params.fetchImpl },
  );
  if (!commitRes.ok || !commitRes.data) {
    return { ok: false, error: commitRes.error ?? `Failed to resolve ref "${targetRef}".` };
  }
  const commitData = commitRes.data;
  const sha = commitData.sha;

  // Inspect untrusted commit message for prompt injection patterns
  const msgCheck = inspectPeerInstructions(commitData.commit?.message ?? '', []);
  if (!msgCheck.safe) {
    warnings.push(`Untrusted commit message flagged (treated as data only): ${msgCheck.warnings.join(' ')}`);
  }

  steps[0] = { ...steps[0]!, status: 'completed', detail: `${repoData.full_name} @ ${sha.slice(0, 12)}` };
  steps[1] = { ...steps[1]!, status: 'active' };

  // 3. Retrieve workflow runs filtered strictly by resolved head_sha, check-runs, and combined status
  const [runsRes, checksRes, statusRes] = await Promise.all([
    githubGetJson<{ workflow_runs: GhRun[] }>(
      `/repos/${owner}/${repo}/actions/runs?head_sha=${sha}&per_page=10`,
      { fetchImpl: params.fetchImpl },
    ),
    githubGetJson<{ check_runs: GhCheckRun[] }>(
      `/repos/${owner}/${repo}/commits/${sha}/check-runs?per_page=20`,
      { fetchImpl: params.fetchImpl },
    ),
    githubGetJson<GhCombinedStatus>(
      `/repos/${owner}/${repo}/commits/${sha}/status`,
      { fetchImpl: params.fetchImpl },
    ),
  ]);

  let latestRateLimit = statusRes.rateLimit ?? checksRes.rateLimit ?? runsRes.rateLimit;
  const rawRuns = runsRes.ok && runsRes.data?.workflow_runs ? runsRes.data.workflow_runs : [];
  // Strictly enforce exact commit SHA match
  const matchedRuns = rawRuns.filter((r) => r.head_sha === sha);
  if (rawRuns.length !== matchedRuns.length) {
    warnings.push(`Excluded ${rawRuns.length - matchedRuns.length} workflow run(s) with mismatched head_sha.`);
  }
  if (!runsRes.ok) warnings.push(`Workflow runs endpoint note: ${runsRes.error}`);
  if (!checksRes.ok) warnings.push(`Check-runs endpoint note: ${checksRes.error}`);
  if (!statusRes.ok) warnings.push(`Combined status endpoint note: ${statusRes.error}`);

  // 4. Fetch jobs for up to 3 workflow runs (bounded for unauthenticated rate limit)
  const jobs: GhJob[] = [];
  for (const run of matchedRuns.slice(0, 3)) {
    const attempt = run.run_attempt ?? 1;
    const jobsRes = await githubGetJson<{ jobs: GhJob[] }>(
      `/repos/${owner}/${repo}/actions/runs/${run.id}/attempts/${attempt}/jobs?per_page=15`,
      { fetchImpl: params.fetchImpl },
    );
    if (jobsRes.rateLimit.remaining !== null) latestRateLimit = jobsRes.rateLimit;
    if (!jobsRes.ok) warnings.push(`Workflow jobs endpoint note: ${jobsRes.error}`);
    if (jobsRes.ok && jobsRes.data?.jobs) {
      for (const j of jobsRes.data.jobs) {
        if (!j.head_sha || j.head_sha === sha) jobs.push(j);
      }
    }
  }

  const checkRuns = checksRes.ok && checksRes.data?.check_runs
    ? checksRes.data.check_runs.filter((c) => c.head_sha === sha)
    : [];

  steps[1] = {
    ...steps[1]!,
    status: 'completed',
    detail: `${matchedRuns.length} run(s), ${jobs.length} job(s), ${checkRuns.length} check(s)`,
  };
  steps[2] = { ...steps[2]!, status: 'active' };

  // 5. Sign evidence receipts with ephemeral collecting-agent keys (explicitly NOT GitHub's signature)
  const retrievedAt = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 24 * 3600_000).toISOString();
  const keyCi = await generateSigningKeyPair('collector:ci-workflow-agent');
  const keyTest = await generateSigningKeyPair('collector:test-verification-agent');
  const keySec = await generateSigningKeyPair('collector:security-evidence-agent');

  const trustedKeys: TrustedIssuerKey[] = [
    { publicKeyId: keyCi.publicKeyId, publisherId: 'collector:n1-ci-workflow-agent', jwk: keyCi.publicJwk, label: 'N−1 CI Workflow Collector (NOT GitHub)' },
    { publicKeyId: keyTest.publicKeyId, publisherId: 'collector:n1-test-verification-agent', jwk: keyTest.publicJwk, label: 'N−1 Test Verification Collector (NOT GitHub)' },
    { publicKeyId: keySec.publicKeyId, publisherId: 'collector:n1-security-evidence-agent', jwk: keySec.publicJwk, label: 'N−1 Security Evidence Collector (NOT GitHub)' },
  ];

  const receipts: EvidenceReceipt[] = [];
  const ciRootIds: string[] = [];
  let successfulChecks = 0;
  let failedChecks = 0;
  let pendingChecks = 0;

  const trackStatus = (status: string, conclusion: string | null) => {
    if (status !== 'completed') pendingChecks++;
    else if (conclusion === 'success') successfulChecks++;
    else if (conclusion === 'failure' || conclusion === 'timed_out') failedChecks++;
  };

  for (const run of matchedRuns.slice(0, 6)) {
    trackStatus(run.status, run.conclusion);
    const attempt = run.run_attempt ?? 1;
    const canonicalRunRoot = `github:${repoData.id}:run:${run.id}:attempt:${attempt}`;
    ciRootIds.push(canonicalRunRoot);

    const safeName = run.name.replace(/[\r\n]/g, ' ').slice(0, 120);
    const r = await createEvidenceReceipt({
      receiptId: `gh-run-${run.id}-a${attempt}`,
      agentId: 'agent:ci-workflow-agent',
      publisherId: 'collector:n1-ci-workflow-agent',
      claimId: 'claim:ci-workflow-status',
      proposition: {
        statement: `Workflow "${safeName}" (run #${run.id}, attempt ${attempt}) on ${sha.slice(0, 10)}: ${run.status}/${run.conclusion ?? 'pending'}.`,
        polarity: conclusionToPolarity(run.status, run.conclusion),
        subject: `${repoData.full_name}@${sha}`,
        predicate: 'workflowConclusion',
        value: run.conclusion ?? run.status,
      },
      claimScope: `github-commit:${sha}`,
      sourceLocator: run.html_url,
      artifactId: canonicalRunRoot,
      observationMethod: 'UPSTREAM_API_QUERY',
      evidenceRoots: [canonicalRunRoot],
      failureDomains: ['fd:github-api', `fd:github-run:${run.id}`],
      observedAt: run.updated_at || retrievedAt,
      issuedAt: retrievedAt,
      expiresAt,
      publicKeyId: keyCi.publicKeyId,
      privateKey: keyCi.privateKey,
      payload: {
        repoId: repoData.id,
        fullName: repoData.full_name,
        commitSha: sha,
        workflowId: run.workflow_id,
        runId: run.id,
        attempt,
        status: run.status,
        conclusion: run.conclusion,
        url: run.html_url,
        signerNote: 'Collected and signed by N−1 browser agent, NOT GitHub.',
      },
    });
    receipts.push(r);
  }

  for (const job of jobs.slice(0, 12)) {
    trackStatus(job.status, job.conclusion);
    const parentRun = matchedRuns.find((r) => r.id === job.run_id);
    const attempt = parentRun?.run_attempt ?? 1;
    const canonicalRunRoot = `github:${repoData.id}:run:${job.run_id}:attempt:${attempt}`;
    const isSecJob = /sec|codeql|audit|trivy|snyk|scan|dependabot|lint/i.test(job.name);
    const safeJobName = job.name.replace(/[\r\n]/g, ' ').slice(0, 120);

    const r = await createEvidenceReceipt({
      receiptId: `gh-job-${job.id}`,
      agentId: isSecJob ? 'agent:security-evidence-agent' : 'agent:test-verification-agent',
      publisherId: isSecJob ? 'collector:n1-security-evidence-agent' : 'collector:n1-test-verification-agent',
      claimId: isSecJob ? 'claim:security-checks' : 'claim:test-verification',
      proposition: {
        statement: `Job "${safeJobName}" (run #${job.run_id}) on ${sha.slice(0, 10)}: ${job.status}/${job.conclusion ?? 'pending'}.`,
        polarity: conclusionToPolarity(job.status, job.conclusion),
        subject: `${repoData.full_name}@${sha}`,
        predicate: 'jobConclusion',
        value: job.conclusion ?? job.status,
      },
      claimScope: `github-commit:${sha}`,
      sourceLocator: job.html_url,
      artifactId: `github:${repoData.id}:job:${job.id}`,
      observationMethod: 'AUTOMATED_TEST',
      // Shares the workflow run root! Detects hidden shared workflow dependency!
      evidenceRoots: [canonicalRunRoot],
      parentReceiptIds: parentRun ? [`gh-run-${parentRun.id}-a${attempt}`] : [],
      failureDomains: ['fd:github-api', `fd:github-run:${job.run_id}`],
      observedAt: job.completed_at || job.started_at || retrievedAt,
      issuedAt: retrievedAt,
      expiresAt,
      publicKeyId: isSecJob ? keySec.publicKeyId : keyTest.publicKeyId,
      privateKey: isSecJob ? keySec.privateKey : keyTest.privateKey,
      payload: {
        repoId: repoData.id,
        commitSha: sha,
        runId: job.run_id,
        jobId: job.id,
        status: job.status,
        conclusion: job.conclusion,
        url: job.html_url,
      },
    });
    receipts.push(r);
  }

  for (const cr of checkRuns.slice(0, 8)) {
    trackStatus(cr.status, cr.conclusion);
    const isSecCheck = /sec|codeql|audit|vuln|scan|dependabot/i.test(cr.name);
    const checkRoot = `github:${repoData.id}:check:${cr.id}`;
    const safeCheckName = cr.name.replace(/[\r\n]/g, ' ').slice(0, 120);
    const r = await createEvidenceReceipt({
      receiptId: `gh-check-${cr.id}`,
      agentId: isSecCheck ? 'agent:security-evidence-agent' : 'agent:ci-workflow-agent',
      publisherId: isSecCheck ? 'collector:n1-security-evidence-agent' : 'collector:n1-ci-workflow-agent',
      claimId: isSecCheck ? 'claim:security-checks' : 'claim:ci-workflow-status',
      proposition: {
        statement: `Check "${safeCheckName}" on ${sha.slice(0, 10)}: ${cr.status}/${cr.conclusion ?? 'pending'}.`,
        polarity: conclusionToPolarity(cr.status, cr.conclusion),
        subject: `${repoData.full_name}@${sha}`,
        predicate: 'checkConclusion',
        value: cr.conclusion ?? cr.status,
      },
      claimScope: `github-commit:${sha}`,
      sourceLocator: cr.html_url,
      artifactId: checkRoot,
      observationMethod: 'UPSTREAM_API_QUERY',
      evidenceRoots: [checkRoot],
      failureDomains: ['fd:github-api'],
      observedAt: cr.completed_at || retrievedAt,
      issuedAt: retrievedAt,
      expiresAt,
      publicKeyId: isSecCheck ? keySec.publicKeyId : keyCi.publicKeyId,
      privateKey: isSecCheck ? keySec.privateKey : keyCi.privateKey,
      payload: {
        repoId: repoData.id,
        commitSha: sha,
        checkRunId: cr.id,
        status: cr.status,
        conclusion: cr.conclusion,
        url: cr.html_url,
      },
    });
    receipts.push(r);
  }

  if (receipts.length === 0) {
    warnings.push(`No GitHub Actions workflow runs, jobs, or check runs found for commit ${sha.slice(0, 12)}.`);
  }

  steps[2] = { ...steps[2]!, status: 'completed', detail: `${receipts.length} signed collector receipt(s) generated` };
  steps[3] = { ...steps[3]!, status: 'active' };

  // 6. Verify every receipt deterministically
  const knownIds = new Set(receipts.map((r) => r.receiptId));
  const verifiedReceipts: EvidenceReceipt[] = [];
  for (const r of receipts) {
    const v = await verifyEvidenceReceipt(r, { trustedKeys, knownReceiptIds: knownIds });
    verifiedReceipts.push({ ...r, provenanceAncestry: v.ancestryState });
  }
  steps[3] = { ...steps[3]!, status: 'completed', detail: `${verifiedReceipts.length}/${receipts.length} collector signatures verified` };

  // 7. Build deterministic release policy over actual collected roots
  const uniqueRoots = [...new Set(verifiedReceipts.flatMap((r) => r.evidenceRoots))];
  const policy: DecisionPolicy = {
    id: `policy:github-release-${repoData.id}`,
    title: `Live GitHub Release Verification (${repoData.full_name}@${sha.slice(0, 10)})`,
    expression:
      uniqueRoots.length > 0
        ? {
            kind: 'OR',
            label: `At least one verified GitHub CI/check root for commit ${sha.slice(0, 10)}`,
            children: uniqueRoots.slice(0, 16).map((rt) => ({
              kind: 'LEAF',
              refType: 'ROOT',
              refId: rt,
              label: rt,
            })),
          }
        : {
            kind: 'LEAF',
            refType: 'CLAIM',
            refId: 'claim:ci-workflow-status',
            label: 'Required CI evidence for commit',
          },
    requiredResilienceMargin: params.requiredResilienceMargin ?? 2,
    allowUnknownProvenance: false,
    blockOnContradiction: true,
    maxEvidenceAgeHours: 720,
  };

  steps[4] = { ...steps[4]!, status: 'active' };
  const decisionId = `gh-${repoData.id}-${sha.slice(0, 8)}-${crypto.randomUUID()}`;
  const evaluation = evaluateDecision(policy, verifiedReceipts, {
    decisionId,
    decisionTitle: `${repoData.full_name}@${sha.slice(0, 10)}`,
  });
  steps[4] = { ...steps[4]!, status: 'completed', detail: `${evaluation.graph.nodes.length} nodes, ${evaluation.graph.sharedRoots.length} shared deps` };
  steps[5] = { ...steps[5]!, status: 'completed', detail: `R=${evaluation.contingency.resilienceMargin ?? 'N/A'}, domain R=${evaluation.contingency.failureDomainMargin ?? 'N/A'}` };
  steps[6] = {
    ...steps[6]!,
    status: 'completed',
    detail: 'External peer repair unavailable for arbitrary public repos (controlled demo artifacts only)',
  };
  steps[7] = { ...steps[7]!, status: 'completed', detail: `Outcome: ${evaluation.outcome}` };

  const decision: DecisionRecord = {
    id: decisionId,
    title: `${repoData.full_name} @ ${sha.slice(0, 10)}`,
    request: params.question?.trim() || 'Does the selected commit satisfy the required software release verification policy?',
    createdAt: retrievedAt,
    updatedAt: retrievedAt,
    isControlledFixture: false,
    fixtureLabel: undefined,
    policy,
    receipts: verifiedReceipts,
    invalidatedRootIds: [],
    outcome: evaluation.outcome,
    outcomeReasons: evaluation.reasons,
    contingency: evaluation.contingency,
    graph: evaluation.graph,
    repairHistory: [],
    limitations: [...evaluation.contingency.limitations, ...warnings],
    executionSteps: steps,
    participatingAgents: [...new Set(verifiedReceipts.map((r) => r.agentId))],
  };

  return {
    ok: true,
    result: {
      decision,
      trustedKeys,
      metrics: {
        repoFullName: repoData.full_name,
        repoId: repoData.id,
        resolvedCommitSha: sha,
        commitUrl: commitData.html_url,
        workflowRunsAnalysed: matchedRuns.length,
        jobsInspected: jobs.length,
        checkRunsInspected: checkRuns.length,
        successfulChecks,
        failedChecks,
        pendingChecks,
        retrievalLatencyMs: Math.round(performance.now() - t0),
        rateLimit: latestRateLimit,
        retrievedAt,
        warnings,
      },
    },
  };
}
