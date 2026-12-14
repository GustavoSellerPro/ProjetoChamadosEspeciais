'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),crypto=require('node:crypto');
const source=fs.readFileSync('integracoes/google-forms/Code.gs','utf8')+'\n'+fs.readFileSync('integracoes/google-forms/Monitoramento.gs','utf8');
const DEV='https://sshhyqywxwpijsosxdvz.supabase.co',PROD='https://qpczaqrnxjncetotuhwl.supabase.co',NEW='synthetic-new-01',OLD='synthetic-old-01';
let checks=0;const eq=(a,b)=>{assert.equal(a,b);checks++};const reject=(fn,re)=>{assert.throws(fn,re);checks++};
function harness(options={}){
 const props={SELLERPRO_ENVIRONMENT:'TESTES',SELLERPRO_DEPLOYMENT_ENABLED:'SIM',FORMS_SOURCE_CLASS:'SYNTHETIC',FORMS_HISTORICO_SHEET_ID:OLD,FORMS_NOVO_SHEET_ID:NEW,WEBHOOK_URL:DEV+'/functions/v1/receber-formulario',FORMS_WEBHOOK_SECRET:'synthetic-value-'.repeat(3),SHEETS_TO_SYNC:'Respostas',...options.props};
 const calls=[],triggers=[],logs=[];let activeId=options.activeId??NEW,http=options.http??200;
 const values=[['Data','Nome Completo'],[new Date('2026-01-01T12:00:00Z'),'Pessoa Sintetica']];
 const sheet={getName:()=>options.sheetName??'Respostas',getSheetId:()=>123,getParent:()=>({getId:()=>activeId}),getLastRow:()=>2,getLastColumn:()=>2,getRange:(row,col,n=1,m=1)=>({getValue:()=>values[row-1][col-1],getValues:()=>values.slice(row-1,row-1+n).map(v=>v.slice(col-1,col-1+m)),getDisplayValues:()=>values.slice(row-1,row-1+n).map(v=>v.slice(col-1,col-1+m).map(String))})};
 const ss={getId:()=>activeId,getName:()=> 'Sintetico',getSheetByName:name=>name==='Respostas'?sheet:null};
 const store={getProperty:k=>props[k]??null,setProperty:(k,v)=>{props[k]=v}};
 const ctx={Date,PropertiesService:{getScriptProperties:()=>store},Utilities:{DigestAlgorithm:{SHA_256:'SHA256'},Charset:{UTF_8:'UTF8'},computeDigest:(_,v)=>Array.from(crypto.createHash('sha256').update(v).digest())},SpreadsheetApp:{getActiveSpreadsheet:()=>ss,openById:id=>{assert.equal(id,NEW);return ss}},Logger:{log:x=>logs.push(x)},UrlFetchApp:{fetch:(url,opt)=>{calls.push({url,opt,body:JSON.parse(opt.payload)});return {getResponseCode:()=>http,getContentText:()=>http===200?JSON.stringify({ok:true,tipo:'heartbeat',versao:'0.33'}):'SENSITIVE_FAKE_RESPONSE'}}},ScriptApp:{EventType:{ON_FORM_SUBMIT:'form',CLOCK:'clock'},getProjectTriggers:()=>triggers,newTrigger:name=>{let type;const b={forSpreadsheet:()=>b,onFormSubmit:()=>{type='form';return b},timeBased:()=>b,everyHours:()=>{type='clock';return b},create:()=>triggers.push({getHandlerFunction:()=>name,getEventType:()=>type})};return b}}};
 vm.createContext(ctx);vm.runInContext(source,ctx);return {ctx,props,calls,triggers,logs,event:{range:{getSheet:()=>sheet,getRow:()=>2},namedValues:{'Nome Completo':['Pessoa Sintetica']}}};
}
let h=harness();h.ctx.onFormSubmit(h.event);eq(h.calls.length,1);eq(h.calls[0].url,DEV+'/functions/v1/receber-formulario');eq(h.calls[0].opt.followRedirects,false);eq(h.calls[0].body.origem_id,'gsheet:'+NEW+':123:2');eq(h.calls[0].body.enviado_em,'2026-01-01T12:00:00.000Z');eq(h.calls[0].body.respostas['Nome Completo'],'Pessoa Sintetica');
for(const props of [{WEBHOOK_URL:PROD+'/functions/v1/receber-formulario'},{SELLERPRO_DEPLOYMENT_ENABLED:'NAO'},{FORMS_SOURCE_CLASS:'REAL'},{FORMS_NOVO_SHEET_ID:OLD},{FORMS_WEBHOOK_SECRET:'curto'}]){h=harness({props});reject(()=>h.ctx.onFormSubmit(h.event),/incompatível/);eq(h.calls.length,0)}
h=harness({activeId:OLD});reject(()=>h.ctx.onFormSubmit(h.event),/planilha NOVA/);eq(h.calls.length,0);reject(()=>h.ctx.instalarGatilho(),/planilha NOVA/);eq(h.triggers.length,0);
h=harness({sheetName:'Outra'});h.ctx.onFormSubmit(h.event);eq(h.calls.length,0);
h=harness();reject(()=>h.ctx.onFormSubmit(),/manualmente/);h.ctx.instalarGatilho();h.ctx.instalarGatilho();eq(h.triggers.length,1);h.ctx.instalarMonitoramentoSaude();h.ctx.instalarMonitoramentoSaude();eq(h.triggers.length,2);eq(h.calls[0].body.tipo,'heartbeat');eq(h.calls[0].body.origem_planilha,NEW);
h=harness({activeId:OLD});h.ctx.importarHistorico();eq(h.calls.length,1);eq(h.calls[0].body.entradas[0].origem_id,'gsheet:'+OLD+':123:2');eq(h.props.IMPORT_HISTORICO_NEXT_ROW_123,'3');h.ctx.importarHistorico();eq(h.calls.length,1);
h=harness({activeId:OLD,http:500});reject(()=>h.ctx.importarHistorico(),/HTTP 500/);eq(h.props.IMPORT_HISTORICO_NEXT_ROW_123,undefined);try{h.ctx.importarHistorico()}catch(e){eq(e.message.includes('SENSITIVE_FAKE_RESPONSE'),false)}
h=harness({http:500});reject(()=>h.ctx.instalarMonitoramentoSaude(),/HTTP 500/);eq(h.triggers.length,0);
console.log(checks+' verificações do Apps Script real com serviços simulados aprovadas');
