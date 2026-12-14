'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
(async()=>{
 let n=0;
 for(const slug of ['criar-funcionario','definir-senha','gerenciar-funcionarios']){
  const dir=path.join(__dirname,'../deploy/v040-sec/edge-dev-cloudflare',slug);
  const {corsHeaders,rejectOrigin}=await import(path.join(dir,'cors.mjs'));
  for(const o of ['https://sellerpro-chamados-dev.pages.dev','http://127.0.0.1:8765']){
   const h=corsHeaders(o);assert.equal(h['Access-Control-Allow-Origin'],o);assert.equal(h.Vary,'Origin');assert.equal(h['Cache-Control'],'no-store');n+=3;
  }
  for(const o of [null,'null','*','https://sellerpro-chamados-prod.pages.dev','https://gustavosellerpro.github.io','https://abc.sellerpro-chamados-dev.pages.dev','https://sellerpro-chamados-dev.pages.dev.evil.example.com','http://localhost:8765','http://127.0.0.1:8766','http://sellerpro-chamados-dev.pages.dev']){assert.equal(corsHeaders(o),null);n++}
  const bad=rejectOrigin();assert.equal(bad.status,403);assert.equal(bad.headers.has('Access-Control-Allow-Origin'),false);n+=2;
  const src=fs.readFileSync(path.join(dir,'index.ts'),'utf8');
  for(const token of ['auth.getUser(token)','sp40_mfa_session_ok','sshhyqywxwpijsosxdvz.supabase.co','if (!headers) return rejectOrigin()']){assert.ok(src.includes(token));n++}
 }
 console.log(n+' verificações CORS aprovadas (sintéticas)');
})().catch(()=>{console.error('Teste CORS falhou');process.exitCode=1});
