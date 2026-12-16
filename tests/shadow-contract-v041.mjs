import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {isSyntheticEntry,isSyntheticBatch,pinnedTargets} from '../deploy/v041-shadow/receber-formulario/shadow-contract.mjs';
const ctx=vm.createContext({Date});vm.runInContext(fs.readFileSync('integracoes/google-forms-shadow/Shadow.gs','utf8'),ctx);
const hist='fixture-target-historico',novo='fixture-target-novo';let checks=0;
const eq=(a,b)=>{assert.equal(a,b);checks++};
for(const [kind,id,tab] of [['historico',hist,41001],['novo',novo,41002]]){
 for(let seq=1;seq<=500;seq++){
  const entry=JSON.parse(JSON.stringify(ctx.shadowPayload_(kind,id,tab,seq+1,[ctx.shadowFixture_(kind,seq)]).entradas[0]));
  eq(isSyntheticEntry(entry,hist,novo),true);
  if(seq<=5){const modified=structuredClone(entry);modified.respostas[Object.keys(modified.respostas)[1]]='CONTEUDO_NAO_PERMITIDO';eq(isSyntheticEntry(modified,hist,novo),false);eq(isSyntheticEntry({...entry,extra:'texto'},hist,novo),false);eq(isSyntheticEntry({...entry,enviado_em:'2026-01-02T00:00:00.000Z'},hist,novo),false);eq(isSyntheticEntry({...entry,origem_id:entry.origem_id.replace(':'+tab+':',':999:')},hist,novo),false);eq(isSyntheticBatch({entradas:[entry]},hist,novo),true);eq(isSyntheticBatch({entradas:[entry,entry]},hist,novo),false);eq(isSyntheticBatch({entradas:[entry],extra:'texto'},hist,novo),false);}
 }
}
eq(isSyntheticBatch({entradas:[]},hist,novo),false);eq(isSyntheticBatch({entradas:[null]},hist,novo),false);eq(await pinnedTargets(hist,novo),false);eq(await pinnedTargets(hist,hist),false);
const edge=fs.readFileSync('deploy/v041-shadow/receber-formulario/index.ts','utf8');eq(edge.indexOf('if (!isSyntheticBatch(')<edge.indexOf('const admin = createClient('),true);eq(edge.includes('SELLERPRO_DEV_FORMS_ENABLED'),true);
console.log(checks+' verificações do contrato sintético do webhook aprovadas');
