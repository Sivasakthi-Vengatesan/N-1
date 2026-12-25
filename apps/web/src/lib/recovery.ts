import {evaluateDecision,verifyEvidenceReceipt} from '@n1/sdk';
import {createReleaseReviewFixtureBundle} from './fixtures';

export async function simulateRecovery(){
  const bundle=await createReleaseReviewFixtureBundle();
  const [attestation,tests,audit]=await Promise.all([
    'agent:slsa-attestation-checker','agent:independent-repro-verifier','agent:static-ast-auditor'
  ].map(id=>bundle.issueRepairReceipt(id)));
  if(!attestation||!tests||!audit) throw Error('Missing recovery evidence');
  const retained=[...bundle.initialReceipts,attestation];
  for(const receipt of [...retained,tests,audit]){
    const check=await verifyEvidenceReceipt(receipt,{trustedKeys:bundle.trustedKeys});
    if(!check.admissible)throw Error(check.errors.join(', '));
  }
  return [[...retained,tests],retained,[...retained,audit]].map(receipts=>{
    const result=evaluateDecision(bundle.policy,receipts);
    return {outcome:result.outcome,margin:result.contingency.resilienceMargin,count:receipts.length};
  });
}
