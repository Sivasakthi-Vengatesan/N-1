import './prepare-model.mjs';
import { cpSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const base='/N-1';
const stage=mkdtempSync(resolve('apps/pages-'));
const copy=(src,dst)=>cpSync(src,dst,{recursive:true});
const read=p=>readFileSync(p,'utf8');
const write=(p,s)=>writeFileSync(p,s);
for(const name of ['tsconfig.json','postcss.config.mjs','public','package.json'])copy('apps/web/'+name,join(stage,name));
cpSync('apps/web/src',join(stage,'src'),{recursive:true,filter:p=>!['app/api','decisions/[id]'].some(end=>p.replaceAll('\\','/').endsWith(end))});
const detail=join(stage,'src/app/decisions/detail');
mkdirSync(detail);
write(join(detail,'page.tsx'),read('apps/web/src/app/decisions/[id]/page.tsx')
  .replace("import { useParams } from 'next/navigation';","import { useState, useEffect } from 'react';")
  .replace('const params = useParams<{ id: string }>();',`const [params,setParams]=useState({id:''});
    useEffect(()=>setParams({id:new URLSearchParams(location.search).get('id')||''}),[]);`));
write(join(stage,'next.config.mjs'),`export default {output:'export',basePath:'${base}',trailingSlash:true,images:{unoptimized:true}};`);
execFileSync(process.execPath,[resolve('node_modules/next/dist/bin/next'),'build'],{cwd:stage,stdio:'inherit',env:{...process.env,NEXT_PUBLIC_PAGES_BASE:base}});
const out=join(stage,'out');
write(join(out,'index.html'),read(join(out,'landing.html')).replace(/href="\/(?!\/)([\w-]+)/g,'href="'+base+'/$1/'));
write(join(out,'.nojekyll'),'');
for(const peer of ['evidence-peer','verification-peer']){
  copy('apps/'+peer+'/public',join(out,peer));
  for(const asset of ['runtime','agent-panel.js'])copy(join(out,asset),join(out,peer,asset));
}
copy(out,'_site');
console.log('Static export ready in _site');
