'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync('integracoes/google-forms-shadow/Shadow.gs','utf8');let checks=0;
const eq=(a,b)=>{assert.deepEqual(a,b);checks++};const fail=(fn,re)=>{assert.throws(fn,re);checks++};
function harness(){
 const props=new Map(),pins={},sheets={},calls=[],triggers=[],srcReads=[];let response=200,ackOverride=null,locked=false;
 const store={getProperty:k=>props.get(k)??null,setProperty:(k,v)=>props.set(k,v)};
 const context={Date,PropertiesService:{getScriptProperties:()=>store},Utilities:{DigestAlgorithm:{SHA_256:'SHA256'},Charset:{UTF_8:'UTF8'},computeDigest:(_,v)=>Array.from(Buffer.from(pins[v]||'00'.repeat(32),'hex'))},SpreadsheetApp:{openById:id=>({getSheetById:n=>sheets[id]?.tab===n?sheets[id]:null}),flush:()=>{}},LockService:{getScriptLock:()=>({tryLock:()=>{if(locked)return false;locked=true;return true},releaseLock:()=>locked=false})},UrlFetchApp:{fetch:(url,opt)=>{const payload=JSON.parse(opt.payload);calls.push({url,opt,payload});return {getResponseCode:()=>response,getContentText:()=>response===200?JSON.stringify(ackOverride??{ok:true,aceitos:payload.entradas.length,inseridos:payload.entradas.length,existentes:0}):'DADO_FICTICIO_NAO_LOGAR'}}},ScriptApp:{EventType:{CLOCK:'clock'},getProjectTriggers:()=>triggers.slice(),newTrigger:name=>({timeBased:()=>({everyMinutes:n=>({create:()=>triggers.push({getHandlerFunction:()=>name,getEventType:()=> 'clock',n})})})}),deleteTrigger:t=>triggers.splice(triggers.indexOf(t),1)}};
 vm.createContext(context);vm.runInContext(source,context);
 const schemas=vm.runInContext('JSON.parse(JSON.stringify(SHADOW_SCHEMAS))',context),config=vm.runInContext('JSON.parse(JSON.stringify(SHADOW_PINS))',context);
 for(const kind of ['historico','novo']){
 const src='fixture-source-'+kind,dst='fixture-target-'+kind,tab=config[kind].targetTab,header=schemas[kind].slice();pins[src]=config[kind].source;pins[dst]=config[kind].target;
 const production={tab:config[kind].sourceTab,header,last:10,getName:()=> 'Respostas',getLastRow:()=>production.last,getLastColumn:()=>production.header.length,getRange:(row,col,n,m)=>{assert.equal(row,1);assert.equal(n,1);srcReads.push([row,col,n,m]);return {getDisplayValues:()=>[production.header]}}};
 const dev={tab,header:header.slice(),rows:[],formula:false,getName:()=> 'Espelho DEV '+kind,getLastColumn:()=>dev.header.length,getLastRow:()=>dev.rows.length+1,getMaxRows:()=>1000,getRange:(row,col,n,m)=>row===1?{getDisplayValues:()=>[dev.header]}:{getValues:()=>Array.from({length:n},(_,i)=>dev.rows[row-2+i]??Array(m).fill('')),getFormulas:()=>Array.from({length:n},()=>Array(m).fill(dev.formula?'=1':'')),setValues:v=>v.forEach((a,i)=>{dev.rows[row-2+i]=a})}};
 sheets[src]=production;sheets[dst]=dev;const prefix='SHADOW_'+kind.toUpperCase()+'_';props.set(prefix+'SOURCE_ID',src);props.set(prefix+'TARGET_ID',dst);props.set(prefix+'TARGET_TAB',String(tab));
 }
 props.set('SHADOW_WEBHOOK_URL',vm.runInContext('SHADOW_URL',context));props.set('SHADOW_WEBHOOK_SECRET','fixture-'.repeat(6));props.set('SHADOW_ENABLED','NAO');
 return {ctx:context,props,sheets,calls,triggers,srcReads,status:()=>JSON.parse(JSON.stringify(context.shadowStatus())),http:n=>response=n,ack:v=>ackOverride=v,lock:v=>locked=v};
}
let h=harness();eq(h.ctx.shadowRun(),'DESABILITADO');eq(h.calls.length,0);eq(h.srcReads.length,0);eq(h.ctx.shadowPreflight(),'PREFLIGHT_OK');eq(h.ctx.shadowInitialize(),'INICIALIZADO_DESABILITADO');fail(()=>h.ctx.shadowInitialize(),/INICIALIZACAO/);fail(()=>h.ctx.shadowInstallTrigger(),/INSTALACAO/);
h.props.set('SHADOW_ENABLED','SIM');eq(h.ctx.shadowRun(),'OK');eq(h.calls.length,2);eq(h.calls[0].payload.entradas.length,5);eq(h.calls[1].payload.entradas.length,5);eq(h.calls[0].opt.followRedirects,false);eq(h.calls[0].payload.entradas[0].origem_id,'gsheet:fixture-target-historico:41001:2');eq(h.calls[1].payload.entradas[0].origem_id,'gsheet:fixture-target-novo:41002:2');eq(h.status().flows[1].accepted,5);eq(h.ctx.shadowRun(),'OK');eq(h.calls.length,2);eq(h.srcReads.every(r=>r[0]===1&&r[2]===1),true);
h.sheets['fixture-source-novo'].last=100;h.http(500);fail(()=>h.ctx.shadowRun(),/HTTP_500/);eq(h.status().flows[1].pending,true);eq(h.status().flows[1].accepted,5);const previous=JSON.stringify(h.calls.at(-1).payload);h.sheets['fixture-source-novo'].last=110;h.http(200);eq(h.ctx.shadowRun(),'OK');eq(JSON.stringify(h.calls.at(-1).payload),previous);eq(h.status().flows[1].accepted,10);eq(h.ctx.shadowRun(),'OK');eq(h.status().flows[1].accepted,15);
h.ctx.shadowInstallTrigger();h.ctx.shadowInstallTrigger();eq(h.triggers.length,1);eq(h.triggers[0].n,15);eq(h.ctx.shadowDisable(),'DESABILITADO');eq(h.triggers.length,0);eq(h.ctx.shadowRun(),'DESABILITADO');
h=harness();h.props.set('SHADOW_NOVO_TARGET_ID','fixture-source-novo');fail(()=>h.ctx.shadowPreflight(),/ROTEAMENTO/);
h=harness();h.props.set('SHADOW_WEBHOOK_URL','https://prod.example.com');fail(()=>h.ctx.shadowPreflight(),/DESTINO/);
h=harness();h.sheets['fixture-source-novo'].header.push('Campo novo');fail(()=>h.ctx.shadowPreflight(),/SCHEMA/);
h=harness();h.ctx.shadowInitialize();h.props.set('SHADOW_ENABLED','SIM');h.sheets['fixture-target-historico'].formula=true;fail(()=>h.ctx.shadowRun(),/FORMULA/);eq(h.calls.length,0);
h=harness();h.ctx.shadowInitialize();h.props.set('SHADOW_ENABLED','SIM');h.ack({ok:true,aceitos:0,inseridos:0,existentes:0});fail(()=>h.ctx.shadowRun(),/ACK_INVALIDO/);eq(h.status().flows[0].pending,true);
h=harness();h.ctx.shadowInitialize();h.props.set('SHADOW_ENABLED','SIM');h.lock(true);fail(()=>h.ctx.shadowRun(),/OCUPADO/);eq(h.calls.length,0);
for(const k of ['historico','novo']){h=harness();for(let i=1;i<=10;i++){const f=h.ctx.shadowFixture_(k,i);eq(f.length,k==='historico'?19:16);eq(f[0].getUTCFullYear(),2026);eq(f.some(v=>typeof v==='string'&&/^https?:/.test(v)),false)}}
console.log(checks+' verificações do espelhamento sintético aprovadas');
