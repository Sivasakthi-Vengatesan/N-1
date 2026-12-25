// Executable Open Agentic Web site actions — N−1 Evidence Acquisition Peer
// Uses browser Web Crypto API (ECDSA P-256 + SHA-256). Zero LLM, zero secrets.

const FIXTURE_METADATA = {
  'version-a': { package: 'n1-release-fixture', version: '1.0.0-a', label: 'HEALTHY', primaryCiPassed: true, total: 4, failed: 0 },
  'version-b': { package: 'n1-release-fixture', version: '1.0.0-b', label: 'HIDDEN_BUG', primaryCiPassed: true, total: 4, failed: 0, note: 'Primary CI omits discountPercent===100 boundary test.' },
  'version-c': { package: 'n1-release-fixture', version: '1.0.0-c', label: 'REPAIRED', primaryCiPassed: true, total: 4, failed: 0 },
};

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

export async function get_verification_capabilities() {
  return {
    peerId: 'evidence_acquisition_peer',
    protocolVersion: '1.0.0',
    actions: ['get_verification_capabilities', 'inspect_release_manifest', 'issue_evidence_receipt'],
    supportedArtifacts: Object.keys(FIXTURE_METADATA),
    failureDomain: 'fd:primary-ci',
    note: 'Reports primary CI metadata only. Does NOT execute independent boundary tests.',
  };
}

export async function inspect_release_manifest({ version = 'version-b' } = {}) {
  const meta = FIXTURE_METADATA[version];
  if (!meta) return { ok: false, error: `Unsupported artifact version: ${version}` };
  return { ok: true, retrievedAt: new Date().toISOString(), ...meta };
}

export async function issue_evidence_receipt({ version = 'version-b' } = {}) {
  const meta = FIXTURE_METADATA[version];
  if (!meta) return { ok: false, error: `Unsupported artifact version: ${version}` };
  const keys = await getKeys();
  const payload = { version, suite: 'primary-ci', passed: meta.primaryCiPassed, total: meta.total, failed: meta.failed };
  const digest = 'sha256:' + toHex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonicalJson(payload))));
  const now = new Date().toISOString();
  const unsigned = {
    protocolVersion: '1.0.0',
    receiptId: `peer-ev-${version}-${Date.now().toString(36)}`,
    agentId: 'agent:evidence-acquisition-peer',
    publisherId: 'pub:evidence-acquisition-peer',
    claimId: 'claim:release-correctness',
    proposition: { statement: `Primary CI for ${version} reported PASS (${meta.total}/${meta.total}).`, polarity: 'SUPPORTS' },
    claimScope: `n1-release-fixture:${version}`,
    sourceLocator: `${location.origin}/#${version}`,
    artifactId: `root:fixture-${version}-primary-ci`,
    observationMethod: 'UPSTREAM_API_QUERY',
    evidenceRoots: [`root:fixture-${version}-primary-ci`],
    parentReceiptIds: [],
    observedAt: now,
    issuedAt: now,
    expiresAt: new Date(Date.now() + 86400_000).toISOString(),
    contentDigest: digest,
    failureDomains: ['fd:primary-ci'],
    signingAlgorithm: 'ECDSA_P256_SHA256',
    publicKeyId: 'ephemeral-evidence-peer-p256',
  };
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, keys.privateKey, new TextEncoder().encode(canonicalJson(unsigned)));
  const publicJwk = await crypto.subtle.exportKey('jwk', keys.publicKey);
  return { ok: true, receipt: { ...unsigned, signature: toB64Url(sig), payload }, publicJwk };
}

async function inspect_public_commit({repo,sha}) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || repo.split('/').some(v=>v==='.'||v==='..') || !/^[0-9a-f]{40}$/.test(sha)) throw Error('Invalid commit');
  const response=await fetch('https://api.github.com/repos/'+repo+'/git/trees/'+sha,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!response.ok) throw Error('GitHub HTTP '+response.status);
  const data=await response.json();
  if(!Array.isArray(data.tree)) throw Error('Missing commit data');
  return {repo,sha,kind:'tracked entries',count:data.tree.length};
}

export const siteActions = {
  inspect_public_commit,
  get_verification_capabilities,
  inspect_release_manifest,
  issue_evidence_receipt,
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
