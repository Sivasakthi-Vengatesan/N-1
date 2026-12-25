import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

const runtime='https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2/dist/';
const model='https://huggingface.co/Xenova/all-MiniLM-L6-v2/resolve/751bff37182d3f1213fa05d7196b954e230abad9/';
const assets={
  'transformers.min.js':'bcf7cf304e51f470ed59409622b9d6ffbad80dfcf5baf6a40c919e4b9c4ff812',
  'ort-wasm.wasm':'bbdcb6b3c7d294577d806077630460be4e13ca35a345acb5e81188e9649fa74a',
  'ort-wasm-simd.wasm':'9bd07bababc65f53d061f457233eeae501be7ceb8a2adb9eef52d87fe776d865',
  'minilm/tokenizer_config.json':'9261e7d79b44c8195c1cada2b453e55b00aeb81e907a6664974b4d7776172ab3',
  'minilm/config.json':'7135149f7cffa1a573466c6e4d8423ed73b62fd2332c575bf738a0d033f70df7',
  'minilm/tokenizer.json':'da0e79933b9ed51798a3ae27893d3c5fa4a201126cef75586296df9b4d2c62a0',
  'minilm/onnx/model_quantized.onnx':'afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1'
};
const digest=data=>createHash('sha256').update(data).digest('hex');
await Promise.all(Object.entries(assets).map(async ([name,hash])=>{
  const dest='apps/web/public/review-model/'+name;
  const existing=await readFile(dest).catch(()=>null);
  if(existing && digest(existing)===hash)return;
  const url=name.startsWith('minilm/')?model+name.slice(7):runtime+name;
  for(let attempt=1;attempt<=3;attempt++){
    try {
      const response=await fetch(url,{signal:AbortSignal.timeout(120000)});
      if(!response.ok)throw Error(name+' HTTP '+response.status);
      const bytes=Buffer.from(await response.arrayBuffer());
      if(digest(bytes)!==hash)throw Error('Integrity failure '+name);
      await mkdir(dirname(dest),{recursive:true});
      await writeFile(dest,bytes);
      return;
    }catch(error){
      if(attempt===3)throw error;
      await new Promise(resolve=>setTimeout(resolve,1500*attempt));
    }
  }
}));
