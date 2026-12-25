import { expect, test, vi, afterEach } from 'vitest';
import { reviewRelease, type Note } from '../apps/web/src/lib/review';
import network from '../apps/web/public/agent-network.json';

afterEach(()=>vi.unstubAllGlobals());

test('hosted review passes specialist findings to the verifier and keeps the key on the model router',async()=>{
  const prompts:string[]=[];
  const notes:Note[]=[];
  vi.stubGlobal('fetch',async(url:string, options:RequestInit)=>{
    const auth=new Headers(options.headers).get('authorization');
    if(url.startsWith('https://openrouter.ai/')){
      expect(auth).toBe('Bearer test-only');
      const prompt=String(options.body);
      expect(prompt).not.toContain('test-only');
      prompts.push(prompt);
      return Response.json({choices:[{message:{content:['PIN','REBUILD','WORKSPACES','OUTAGE','unverified history of failures'][prompts.length-1]}}]});
    }
    expect(auth).toBeNull();
    if(url==='/agent-network.json')return Response.json(network);
    return new Response(null,{status:404});
  });
  const decision={request:'Review this release',receipts:[],contingency:{resilienceMargin:4,failureDomainMargin:1},outcome:'QUARANTINE',outcomeReasons:['shared source']};
  await reviewRelease(decision as Parameters<typeof reviewRelease>[0],
    {repoFullName:'example/sample',resolvedCommitSha:'a'.repeat(40)} as Parameters<typeof reviewRelease>[1],
    'byok-hosted',{provider:'openrouter',model:'test-model',apiKeyInMemory:'test-only'} as Parameters<typeof reviewRelease>[3],
    n=>notes.push(n),new AbortController().signal);
  expect(notes).toHaveLength(5);
  expect(prompts[3]).toContain('Repeat the build outside');
  expect(prompts[3]).toContain('Inspect nested package manifests');
  expect(prompts[4]).toContain('Simulate a GitHub outage');
  expect(prompts[4]).toContain('QUARANTINE');
  expect(notes[4]?.text).toBe('No valid follow-up selected.');
  expect(decision.outcome).toBe('QUARANTINE');
});

test('GitHub access failures stop review before any model call',async()=>{
  const urls:string[]=[];
  vi.stubGlobal('fetch',async(url:string)=>{
    urls.push(url);
    return url==='/agent-network.json'?Response.json(network):new Response(null,{status:403});
  });
  await expect(reviewRelease({} as Parameters<typeof reviewRelease>[0],
    {repoFullName:'example/sample',resolvedCommitSha:'a'.repeat(40)} as Parameters<typeof reviewRelease>[1],
    'byok-hosted',{provider:'openrouter',model:'test-model',apiKeyInMemory:'test-only'} as Parameters<typeof reviewRelease>[3],
    ()=>{},new AbortController().signal)).rejects.toThrow('HTTP 403');
  expect(urls).toHaveLength(2);
  expect(urls.some(url=>url.includes('openrouter'))).toBe(false);
});

test('browser mode passes findings between five roles without sending credentials or contacting an inference API',async()=>{
  const inputs:string[]=[];
  const notes:Note[]=[];
  const terminate=vi.fn();
  class Browser {
    onmessage?: (event:{data:{code:string}})=>void;
    terminate=terminate;
    postMessage({context,choices}:{context:string;choices:Record<string,string>}) {
      inputs.push(context);
      this.onmessage?.({data:{code:Object.keys(choices)[0]!}});
    }
  }
  vi.stubGlobal('Worker',Browser);
  const urls:string[]=[];
  vi.stubGlobal('fetch',async(url:string,options:RequestInit)=>{
    urls.push(url);
    expect(new Headers(options.headers).has('authorization')).toBe(false);
    return url==='/agent-network.json'?Response.json(network):new Response(null,{status:404});
  });
  const decision={request:'Assess this commit',receipts:[],contingency:{resilienceMargin:2,failureDomainMargin:1},outcome:'QUARANTINE',outcomeReasons:['shared origin']};
  await reviewRelease(decision as Parameters<typeof reviewRelease>[0],
    {repoFullName:'example/sample',resolvedCommitSha:'a'.repeat(40)} as Parameters<typeof reviewRelease>[1],
    'browser',{provider:'none',apiKeyInMemory:'must-not-leak'} as Parameters<typeof reviewRelease>[3],
    note=>notes.push(note),new AbortController().signal);
  expect(urls).toHaveLength(2);
  expect(inputs).toHaveLength(5);
  expect(inputs.join('')).not.toContain('must-not-leak');
  expect(inputs[3]).toContain(notes[1]!.text);
  expect(inputs[3]).toContain(notes[2]!.text);
  expect(inputs[4]).toContain(notes[3]!.text);
  expect(terminate).toHaveBeenCalledOnce();
});
