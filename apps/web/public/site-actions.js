export function registerActions(actions) {
  actions.register({name:'inspect_repository',effect:'read',description:'Read latest public GitHub commit and check counts for owner/repo.',
    inputSchema:{type:'object',properties:{repo:{type:'string'}},required:['repo'],additionalProperties:false},
    async execute({repo}){
      if(!/^[\w.-]+\/[\w.-]+$/.test(repo)||repo.split('/').some(v=>v==='.'||v==='..'))throw Error('Expected owner/repo');
      const get=async path=>{
        const response=await fetch('https://api.github.com/repos/'+repo+path,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(12000)});
        if(!response.ok)throw Error('GitHub returned '+response.status);
        return response.json();
      };
      const {sha}=await get('/commits/HEAD');
      const {check_runs,total_count}=await get('/commits/'+sha+'/check-runs?per_page=100');
      return {repo,sha,total_count,sampled:check_runs.length,successful:check_runs.filter(c=>c.conclusion==='success').length,sharedSource:'GitHub API'};
    }});
  actions.register({name:'simulate_source_loss',effect:'read',description:'Given one source id per report, remove a shared source and count distinct sources remaining.',
    inputSchema:{type:'object',properties:{sources:{type:'array',items:{type:'string'}},remove:{type:'string'}},required:['sources','remove'],additionalProperties:false},
    execute:({sources,remove})=>({reports:sources.length,before:new Set(sources).size,after:new Set(sources.filter(s=>s!==remove)).size})});
}
