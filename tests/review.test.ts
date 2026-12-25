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
      return Response.json({choices:[{message:{content:'reply-'+prompts.length}}]});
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
  expect(prompts[3]).toContain('reply-2');
  expect(prompts[3]).toContain('reply-3');
  expect(prompts[4]).toContain('reply-4');
  expect(prompts[4]).toContain('QUARANTINE');
  expect(decision.outcome).toBe('QUARANTINE');
});
