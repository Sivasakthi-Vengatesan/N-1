export function browserReviewer(signal: AbortSignal, status: (text:string)=>void) {
  const base = process.env.NEXT_PUBLIC_PAGES_BASE || '';
  const worker = new Worker(base+'/review-worker.js',{type:'module'});
  return {
    close: () => worker.terminate(),
    rank(role:string,context:string,choices:Record<string,string>) {
      signal.throwIfAborted();
      status('Preparing '+role.toLowerCase());
      return new Promise<string>((resolve,reject)=>{
        const timeout = setTimeout(()=>finish(undefined,'Model download timed out. Please retry.'),150000);
        const cancel = ()=>finish(undefined,'Review stopped');
        function finish(code?:string,error?:string) {
          clearTimeout(timeout);
          signal.removeEventListener('abort',cancel);
          worker.onmessage=null;
          worker.onerror=null;
          if(code && Object.hasOwn(choices,code)) resolve(code);
          else reject(Error(error || 'Invalid browser model selection'));
        }
        signal.addEventListener('abort',cancel,{once:true});
        worker.onerror=()=>finish(undefined,'Cannot load the browser model. Reload in a current browser with WebAssembly enabled.');
        worker.onmessage=({data})=>{
          if(typeof data.progress==='number') {
            status(data.progress<100?'Loading MiniLM · '+data.progress+'%':'Starting MiniLM');
          } else finish(data.code,data.error);
        };
        worker.postMessage({context,choices});
      });
    },
  };
}
