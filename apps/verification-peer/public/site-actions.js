// Executable Open Agentic Web site actions — N−1 Independent Verification Peer
// Executes genuinely separate boundary tests strictly on audited n1-release-fixture versions.

let sessionKeyPair = null;

function canonicalJson(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(canonicalJson).join(',') + ']';
  const keys = Object.keys(v).filter((k) => v[k] !== undefined).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalJson(v[k])).join(',') + '}';
}

function toHex(buf) {
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function toB64Url(buf) {
  return btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function getKeys() {
  if (!sessionKeyPair) {
    sessionKeyPair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  }
  return sessionKeyPair;
}

function computeFixtureTotal(unitPriceCents, quantity, discountPercent, version) {
  const subtotal = unitPriceCents * quantity;
  if (version === 'version-b' && discountPercent === 100) return subtotal; // intentional hidden bug
  return Math.round(subtotal * (1 - discountPercent / 100));
}

export async function get_verification_capabilities() {
  return {
    peerId: 'independent_verification_peer',
    protocolVersion: '1.0.0',
    actions: ['get_verification_capabilities', 'verify_demo_artifact', 'execute_independent_tests', 'get_evidence_receipt'],
    supportedArtifacts: ['version-a', 'version-b', 'version-c'],
    failureDomain: 'fd:independent-peer',
    note: 'Executes audited boundary test cases only. Refuses arbitrary untrusted repository code.',
  };
}

export async function execute_independent_tests({ version = 'version-b' } = {}) {
  if (!['version-a', 'version-b', 'version-c'].includes(version)) {
    return { ok: false, error: `Refused: "${version}" is not an audited fixture artifact.` };
  }
  const cases = [
    [1000, 1, 0, 1000],
    [1000, 1, 50, 500],
    [1000, 1, 100, 0],
    [0, 5, 100, 0],
  ];
  let failed = 0;
  const failures = [];
  for (const [p, q, d, expected] of cases) {
    const actual = computeFixtureTotal(p, q, d, version);
    if (actual !== expected) {
      failed++;
      failures.push(`(${p}, ${q}, ${d}%) expected ${expected}, got ${actual}`);
    }
  }
  return {
    ok: true,
    version,
    suite: 'independent-boundary-tests',
    executedAt: new Date().toISOString(),
    passed: failed === 0,
    total: cases.length,
    failed,
    failures,
  };
}

export async function get_evidence_receipt({ version = 'version-b' } = {}) {
  const testRes = await execute_independent_tests({ version });
  if (!testRes.ok) return testRes;
  const keys = await getKeys();
  const digest = 'sha256:' + toHex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonicalJson(testRes))));
  const now = new Date().toISOString();
  const unsigned = {
    protocolVersion: '1.0.0',
    receiptId: `peer-ver-${version}-${Date.now().toString(36)}`,
    agentId: 'agent:independent-verification-peer',
    publisherId: 'pub:independent-verification-peer',
    claimId: 'claim:release-correctness',
    proposition: {
      statement: testRes.passed
        ? `Independent boundary suite passed ${testRes.total}/${testRes.total} on ${version}.`
        : `Independent boundary suite FAILED (${testRes.failed}/${testRes.total}) on ${version}: ${testRes.failures[0]}`,
      polarity: testRes.passed ? 'SUPPORTS' : 'CONTRADICTS',
    },
    claimScope: `n1-release-fixture:${version}`,
    sourceLocator: `${location.origin}/#${version}`,
    artifactId: `root:fixture-${version}-independent-peer`,
    observationMethod: 'AUTOMATED_TEST',
    evidenceRoots: [`root:fixture-${version}-independent-peer`],
    parentReceiptIds: [],
    observedAt: now,
    issuedAt: now,
    expiresAt: new Date(Date.now() + 86400_000).toISOString(),
    contentDigest: digest,
    failureDomains: ['fd:independent-peer'],
    signingAlgorithm: 'ECDSA_P256_SHA256',
    publicKeyId: 'ephemeral-verification-peer-p256',
  };
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, keys.privateKey, new TextEncoder().encode(canonicalJson(unsigned)));
  const publicJwk = await crypto.subtle.exportKey('jwk', keys.publicKey);
  return { ok: true, testResult: testRes, receipt: { ...unsigned, signature: toB64Url(sig), payload: testRes }, publicJwk };
}

export const verify_demo_artifact = get_evidence_receipt;

async function inspect_public_commit({repo,sha}) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || repo.split('/').some(v=>v==='.'||v==='..') || !/^[0-9a-f]{40}$/.test(sha)) throw Error('Invalid commit');
  const response=await fetch('https://api.github.com/repos/'+repo+'/commits/'+sha,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!response.ok) throw Error('GitHub HTTP '+response.status);
  const data=await response.json();
  if(data.sha!==sha || !Array.isArray(data.files)) throw Error('Missing commit data');
  return {repo,sha,kind:'changed files',count:data.files.length};
}

export const siteActions = {
  inspect_public_commit,
  get_verification_capabilities,
  verify_demo_artifact,
  execute_independent_tests,
  get_evidence_receipt,
};

export function registerActions(actions) {
  for(const [name,execute] of Object.entries(siteActions)){
    const live=name==='inspect_public_commit';
    actions.register({name,execute,effect:'read',
      description:live?'Inspect a public GitHub repository at an exact 40 digit commit.':name.replaceAll('_',' ')+' for the controlled release fixture.',
      inputSchema:{type:'object',additionalProperties:false,
        properties:live?{repo:{type:'string'},sha:{type:'string'}}:{version:{type:'string',enum:['version-a','version-b','version-c']}},
        required:live?['repo','sha']:[]}
    });
  }
}
