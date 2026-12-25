import {expect,test} from 'vitest';
import {simulateRecovery} from '../apps/web/src/lib/recovery';
test('removing the regression suite and admitting a separate audit changes the policy result', async()=>{
  const steps=await simulateRecovery();
  expect(steps.map(s=>s.outcome)).toEqual(['ALLOW','QUARANTINE','ALLOW']);
});
