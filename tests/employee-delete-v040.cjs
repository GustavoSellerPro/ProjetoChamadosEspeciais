'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),{stripTypeScriptTypes}=require('node:module');
const source=fs.readFileSync('deploy/v040-sec/edge-dev-cloudflare/gerenciar-funcionarios/index.ts','utf8').replace(/^import .*;\s*$/gm,'');
const adminId='00000000-0000-4000-8000-000000000001',targetId='00000000-0000-4000-8000-000000000002';
let n=0;const eq=(a,b)=>{assert.equal(a,b);n++};
async function run(opts={}){
 const calls=[];let handler,active=opts.active??false,deleted=false;
 const user={id:adminId,cargo:opts.role??'admin',ativo:true,precisa_trocar_senha:false};
 const target={id:targetId,cargo:opts.targetRole??'usuario',ativo:active};
 const db={from:()=>{let id,update=false;const q={select:()=>q,eq:(k,v)=>{if(k==='id')id=v;return q},update:()=>{update=true;return q},single:async()=>{if(update){calls.push('deactivate');active=false;return {data:{id:targetId}}}return {data:id===adminId?user:target}},maybeSingle:async()=>({data:deleted?null:target})};return q},rpc:async()=>({data:opts.guard??true,error:opts.guardError??null}),auth:{admin:{deleteUser:async()=>{calls.push('delete');deleted=!opts.deleteError;return {error:opts.deleteError??null}}}}};
 const auth={auth:{getUser:async()=>({data:{user:{id:adminId}},error:null})},rpc:async()=>({data:opts.mfa??true})};
 const corsHeaders=origin=>origin==='https://sellerpro-chamados-dev.pages.dev'?{}:null;
 const sandbox={Deno:{env:{get:k=>k==='SUPABASE_URL'?'https://sshhyqywxwpijsosxdvz.supabase.co':'{"default":"synthetic"}'}},createClient:(url,k,o)=>o.global?auth:db,serve:fn=>handler=fn,withMonitor:(slug,fn)=>req=>fn(req,()=>{}),corsHeaders,rejectOrigin:()=>new Response(null,{status:403}),Response,console};
 vm.runInNewContext(stripTypeScriptTypes(source),sandbox);
 const r=await handler(new Request('https://example.invalid',{method:'POST',headers:{Origin:'https://sellerpro-chamados-dev.pages.dev',authorization:'Bearer synthetic','content-type':'application/json'},body:JSON.stringify({action:opts.action??'excluir',user_id:opts.id??targetId,confirmar:opts.confirm??true})}));
 return {status:r.status,calls:calls.join(','),body:await r.json()};
}
(async()=>{
 for(const [opts,status] of [[{role:'usuario'},403],[{mfa:false},403],[{id:adminId},403],[{targetRole:'admin'},403],[{confirm:false},403],[{active:true},409],[{guard:false},409],[{guardError:true},503],[{id:'invalid'},400]]){const r=await run(opts);eq(r.status,status);eq(r.calls,'')}
 let r=await run({action:'desativar',active:true});eq(r.status,200);eq(r.calls,'deactivate');eq(r.body.desativado,true);
 r=await run({action:'desativar'});eq(r.status,200);eq(r.calls,'');
 r=await run({});eq(r.status,200);eq(r.calls,'delete');eq(r.body.excluido,true);
 r=await run({deleteError:true});eq(r.status,409);eq(r.calls,'delete');
 const app=fs.readFileSync('js/app.js','utf8');eq(app.includes('data-delete-employee'),true);eq(app.includes("callAdmin(action,{user_id:id,confirmar:true})"),true);
 console.log(n+' verificações sintéticas de exclusão de funcionários aprovadas');
})().catch(e=>{console.error(e);process.exitCode=1});
