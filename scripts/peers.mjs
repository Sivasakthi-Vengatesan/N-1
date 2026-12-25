import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';

const types={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.json':'application/json'};
for(const [name,port] of [['evidence-peer',3282],['verification-peer',3283]]){
  createServer(async(req,res)=>{
    const file=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
    if(!/^[a-zA-Z0-9_./-]+$/.test(file)||file.includes('..')||!types[extname(file)])return res.writeHead(404).end();
    const root=file.startsWith('runtime/')||file==='agent-panel.js'?'web':name;
    try{
      const body=await readFile(resolve('apps',root,'public',file));
      res.writeHead(200,{'Content-Type':types[extname(file)],'Access-Control-Allow-Origin':'*'}).end(body);
    }catch{res.writeHead(404).end()}
  }).listen(port,'127.0.0.1',()=>console.log(name,port));
}
