'use client';
import { useEffect, useState } from 'react';
import { evaluateDecision } from '@n1/sdk';
import { useN1Store } from '@/lib/store';
import { inspectPeer, peerSites } from '@/lib/review';

export function ReviewPanel({busy,stop,progress}:{busy:boolean;progress:string;stop:()=>void}) {
  const {activeDecision:d, auditEvents,logAuditEvent}=useN1Store();
  const [sites,setSites]=useState<(string|undefined)[]>([]);
  const [pending,setPending]=useState(false);
  const [outage,setOutage]=useState(false);
  useEffect(()=>setSites(peerSites()),[]);
  if(!d || d.isControlledFixture)return null;
  const events=auditEvents.filter(e=>e.parentExecutionId===d.id);
  const meta=events.find(e=>e.type==='EVIDENCE_RECEIVED'&&e.payload?.commitSha)?.payload;
  const entries=events.filter(e=>e.agentId?.startsWith('review/')).reverse();
  const count=entries.filter(e=>e.payload?.model).length;
  const surviving=d.receipts.filter(r=>!r.failureDomains.includes('fd:github-api'));
  const simulated=outage?evaluateDecision(d.policy,surviving,{decisionId:d.id,decisionTitle:d.title}):null;
  const button='rounded border border-[#f2ede6]/25 px-3 py-2 text-xs hover:bg-white/10 disabled:opacity-40';
  async function query(site:string){
    if(!d||!meta||!window.confirm('Share public repository '+meta.repo+' and commit '+meta.commitSha+' with '+site+' for a read-only GitHub check?')) return;
    setPending(true);
    try{
      const summary=await inspectPeer(site,String(meta.repo),String(meta.commitSha));
      logAuditEvent({type:'AGENT_INVOKED',agentId:'review/Peer',parentExecutionId:d.id,result:'OK',summary});
    }catch(error){
      logAuditEvent({type:'AGENT_INVOKED',agentId:'review/Peer',parentExecutionId:d.id,result:'ERROR',summary:String(error)});
    }finally{setPending(false)}
  }
  return <section className="space-y-3 rounded-lg border border-[#f2ede6]/16 bg-[#161514] p-4 text-[12.5px] text-[#f2ede6]">
    <h2 className="type-section-heading">Release review · {d.outcome}</h2>
    <p>{d.outcomeReasons.join(' ')}</p>
    {d.limitations.filter(s=>s.includes('endpoint note:')).map((warning,i)=><p key={i} className="text-[#f87171]">Partial evidence · {warning}</p>)}
    {(busy||count>0)&&<p role="status" className="text-[#ff8a3d]">{count}/5 AI reviews · {busy?(progress||'Running'):count===5?'Complete':'Incomplete'} · Advisory only</p>}
    {busy&&<button className={button} onClick={stop}>Stop AI review</button>}
    {entries.map(e=><div key={e.id} className="break-words border-t border-white/10 pt-2">
      <b className={e.result==='OK'?'text-[#ff8a3d]':'text-[#f87171]'}>{e.agentId?.slice(7)}</b> {e.payload?.evidence!=null&&<span className="font-mono text-xs">{String(e.payload.evidence)}</span>}<div>{e.summary}</div>
      {e.payload?.model!=null&&<details className="mt-1 text-white/65"><summary>Inputs and model</summary>{String(e.payload.model)} · {String(e.payload.sources)}</details>}
    </div>)}
    <div className="flex flex-wrap gap-2">
      <button className={button} onClick={()=>setOutage(!outage)}>{outage?'Restore GitHub evidence':'Simulate GitHub outage'}</button>
      {meta&&sites.map((site,i)=>site&&<button key={site} disabled={pending} className={button} onClick={()=>query(site)}>{i?'Verify commit changes':'Inspect repository tree'}</button>)}
    </div>
    {simulated&&<p role="status" className="text-[#ff8a3d]">Simulated outcome · {simulated.outcome} · {surviving.length} of {d.receipts.length} receipts remain. {simulated.reasons.join(' ')}</p>}
    <p className="text-white/60">Peer checks share GitHub as a source. They cannot independently clear the release. Simulations leave the saved decision unchanged.</p>
  </section>;
}
