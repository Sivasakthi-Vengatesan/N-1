import { boot } from './runtime/index.js';
const panel = document.createElement('aside');
panel.style.cssText='position:fixed;right:16px;bottom:60px;z-index:2147483646;width:min(800px,94vw);height:min(650px,78vh);overflow:auto;background:#161514;color:#f2ede6;border:1px solid #51483e;border-radius:10px;--ns-primary:#ff8a3d;--ns-bg:#161514;--ns-font:system-ui';
panel.id='agent-panel';
panel.hidden=true;
const toggle=document.createElement('button');
toggle.style.cssText='position:fixed;z-index:2147483647;bottom:14px;right:16px;padding:10px 16px;background:#ff8a3d;color:#101010;border-radius:6px;font:600 13px system-ui;cursor:pointer';
toggle.setAttribute('aria-controls',panel.id);
toggle.textContent='Chat with agents';
toggle.onclick=()=>{
  panel.hidden=!panel.hidden;
  toggle.textContent=panel.hidden?'Chat with agents':'Close agent chat';
};
document.body.append(panel,toggle);
boot(panel,{originUrl:new URL('./',location.href).href,sandboxWorkerUrl:new URL('./runtime/sandbox-worker.js',import.meta.url).href})
.catch(e=>{panel.textContent='Could not start agent runtime. '+e.message;console.error(e)});
