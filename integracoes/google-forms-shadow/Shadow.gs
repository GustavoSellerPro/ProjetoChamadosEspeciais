// CANDIDATO v0.41-INT-SHADOW. Projeto Apps Script independente. Nunca instalar na produção.
const SHADOW_SCHEMAS = Object.freeze({
  "historico": [
    "Carimbo de data/hora",
    "Endereço de e-mail",
    "Seu nome inteiro",
    "Nome da Loja",
    "Número do CNPJ",
    "E-mail atual da conta",
    "E-mail de uma conta antiga(se aplicável)",
    "MCID(Código do Vendedor)/ Se não possuir conta ativa, colocar como não aplicável.",
    "Telefone cadastrado na sua conta Amazon (Seller Central)",
    "ID do último chamado aberto",
    "É aluno do treinamento Seller Pro? Se sim, qual a data de início?",
    "Você está cadastrado no gerenciamento de contas na Seller Central?",
    "Resumo do caso (ao menos 3 linhas)",
    "Prints/Documento",
    "Número de telefone que entrou em contato com o suporte dos Chamados Especiais.",
    "O CNPJ é MEI?",
    "Se seu caso for sobre FBA, coloque o ID da remessa aqui",
    "Informe o nome do suporte, mentor ou consultor que o direcionou para o chamado especial",
    "Comentarios (Seller Pro)"
  ],
  "novo": [
    "Carimbo de data/hora",
    "Nome Completo",
    "Telefone de Contato (Para Conseguirmos te Enviar Atualizações Sobre seu Caso)",
    "Número CNPJ (Sem Símbolos ou Pontuações)",
    "Seu CNPJ é MEI?",
    "Endereço de Email da sua Conta Amazon",
    "Email de uma Conta Antiga (Se Aplicável)",
    "Nome da sua Loja Amazon",
    "MCID (Código do Vendedor)",
    "Telefone Cadastrado na Amazon",
    "ID de Todos Seus Chamados Referente a Esse Caso (Separar eles com: / )",
    "É aluno da Seller Pro? Se sim, Qual sua Data de Inicio e seu Email Cadastrado no Treinamento?",
    "Descrição do Caso (Mínimo de 3 Linhas)",
    "Prints e Documentos que Agreguem no caso (Se for Sobre Remessa Não Esquecer a Nota Fiscal de Compra e a Ordem de Coleta)",
    "Se seu caso for sobre FBA, Coloque o ID e a Data de Criação da Remessa Aqui",
    "Informe o Nome do Suporte, Mentor ou Consultor que o Direcionou Para os Chamados Especiais"
  ]
});

const SHADOW_PINS = Object.freeze({
 historico:{source:'0aebb80796200132faf55feb7e652e5daaa062562e6dcda3545b365e591b8b38',target:'138524cf4c192a53374ff3d9d3952788be47dd0e003c83b92f15878d1c532a45',sourceTab:304393104,targetTab:41001},
 novo:{source:'89bff6df389ea5361b4c469be8a5e998af2db7a4435c334fdf151e82bc08aaeb',target:'14817b56c41cc2f23f9049f92fec87e91a98505274abeecae74ff60a5704f51c',sourceTab:173145746,targetTab:41002}
});
const SHADOW_URL='https://sshhyqywxwpijsosxdvz.supabase.co/functions/v1/receber-formulario';
const SHADOW_SIZE=5, SHADOW_LIMIT=500;
function shadowFail_(code){throw Error(code);}
function shadowHash_(id){return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,id,Utilities.Charset.UTF_8).map(b=>('0'+(b&255).toString(16)).slice(-2)).join('');}
function shadowHeaders_(a){const h=a.map(x=>String(x).trim());while(h.length&&h[h.length-1]==='')h.pop();return h;}
function shadowSchemaOK_(kind,a){return Object.hasOwn(SHADOW_SCHEMAS,kind)&&JSON.stringify(shadowHeaders_(a))===JSON.stringify(SHADOW_SCHEMAS[kind]);}
function shadowFixture_(kind,seq){
 if(!Object.hasOwn(SHADOW_SCHEMAS,kind)||!Number.isInteger(seq)||seq<1||seq>SHADOW_LIMIT)shadowFail_('FIXTURE_INVALIDA');
 const persona=Math.floor((seq-1)/2)+1,pad=n=>String(n).padStart(5,'0'),p=pad(persona),s=pad(seq);
 const nome='Seller Teste '+p,email='seller'+p+'@'+'example.invalid',loja='Loja Teste '+s,mcid=seq%5===0?'NAO POSSUI':'SYNTHETIC'+s;
 // Nenhum valor, data, identificador ou texto de respostas oficiais participa desta função.
 const dt=new Date(Date.UTC(2026,0,1,0,seq));
 const desc=seq%5===4?'':'Caso sintético: teste de catálogo.\nSegunda linha fictícia.\nTerceira linha fictícia.';
 const answers=kind==='historico'
  ?[dt,email,nome,loja,'',email,'',mcid,'','TESTE'+s,'Não','Não',desc,'','','Não','','Equipe Teste','']
  :[dt,nome,'','','Não',email,'',loja,mcid,'','TESTE'+s,'Não',desc,'','','Equipe Teste'];
 if(answers.length!==SHADOW_SCHEMAS[kind].length)shadowFail_('FIXTURE_SCHEMA');
 return answers;
}
function shadowPayload_(kind,id,tab,start,rows){
 return {entradas:rows.map((row,i)=>{
   const respostas={};SHADOW_SCHEMAS[kind].forEach((h,j)=>{respostas[h]=j===0?row[j].toISOString():String(row[j]);});
   return {origem_id:'gsheet:'+id+':'+tab+':'+(start+i),enviado_em:row[0].toISOString(),respostas};
 })};
}
function shadowConfig_(props){
 const c={};
 for(const kind of ['historico','novo']){
   const prefix='SHADOW_'+kind.toUpperCase()+'_',source=props.getProperty(prefix+'SOURCE_ID'),target=props.getProperty(prefix+'TARGET_ID'),tab=props.getProperty(prefix+'TARGET_TAB');
   if(!source||!target||!tab||!/^[0-9]{1,10}$/.test(tab)||shadowHash_(source)!==SHADOW_PINS[kind].source||shadowHash_(target)!==SHADOW_PINS[kind].target||Number(tab)!==SHADOW_PINS[kind].targetTab||source===target)shadowFail_('ROTEAMENTO_BLOQUEADO');
   c[kind]={source,target,tab:Number(tab),sourceTab:SHADOW_PINS[kind].sourceTab};
 }
 if(new Set([c.historico.source,c.historico.target,c.novo.source,c.novo.target]).size!==4)shadowFail_('ROTEAMENTO_BLOQUEADO');
 if(props.getProperty('SHADOW_WEBHOOK_URL')!==SHADOW_URL)shadowFail_('DESTINO_BLOQUEADO');
 const secret=props.getProperty('SHADOW_WEBHOOK_SECRET');if(!secret||secret.length<32)shadowFail_('SEGREDO_AUSENTE');
 return {c,secret};
}
function shadowSheets_(kind,c){
 const src=SpreadsheetApp.openById(c.source).getSheetById(c.sourceTab),dst=SpreadsheetApp.openById(c.target).getSheetById(c.tab);
 if(!src||!dst||dst.getName()!=='Espelho DEV '+kind)shadowFail_('ABA_BLOQUEADA');
 // Leitura oficial limitada à linha de cabeçalhos e à posição da última linha.
 if(!shadowSchemaOK_(kind,src.getRange(1,1,1,src.getLastColumn()).getDisplayValues()[0])||
    !shadowSchemaOK_(kind,dst.getRange(1,1,1,dst.getLastColumn()).getDisplayValues()[0]))shadowFail_('SCHEMA_ALTERADO');
 return {src,dst};
}
function shadowWithLock_(fn){const lock=LockService.getScriptLock();if(!lock.tryLock(1000))shadowFail_('OCUPADO');try{return fn();}finally{lock.releaseLock();}}
function shadowPreflight(){
 const props=PropertiesService.getScriptProperties(),cfg=shadowConfig_(props);
 for(const kind of ['historico','novo'])shadowSheets_(kind,cfg.c[kind]);
 return 'PREFLIGHT_OK';
}
function shadowInitialize(){
 return shadowWithLock_(()=>{
  const props=PropertiesService.getScriptProperties();
  if(props.getProperty('SHADOW_ENABLED')!=='NAO'||props.getProperty('SHADOW_STATE'))shadowFail_('INICIALIZACAO_BLOQUEADA');
  const cfg=shadowConfig_(props),state={};
  for(const kind of ['historico','novo']){
    const {src,dst}=shadowSheets_(kind,cfg.c[kind]);if(dst.getLastRow()!==1)shadowFail_('DESTINO_NAO_VAZIO');
    // Uma amostra fixa histórica e nova na primeira execução; não importa respostas antigas.
    state[kind]={cursor:1,next:2,pending:null,accepted:0,duplicates:0,batches:0};
  }
  props.setProperty('SHADOW_STATE',JSON.stringify(state));return 'INICIALIZADO_DESABILITADO';
 });
}
function shadowSend_(cfg,payload){
 const r=UrlFetchApp.fetch(SHADOW_URL,{method:'post',contentType:'application/json',payload:JSON.stringify(payload),headers:{'x-forms-webhook-secret':cfg.secret},muteHttpExceptions:true,followRedirects:false});
 if(r.getResponseCode()!==200)shadowFail_('HTTP_'+r.getResponseCode());
 let j;try{j=JSON.parse(r.getContentText());}catch{shadowFail_('ACK_INVALIDO');}
 const count=payload.entradas.length;
 if(!j||j.ok!==true||j.aceitos!==count||!Number.isInteger(j.inseridos)||!Number.isInteger(j.existentes)||j.inseridos<0||j.existentes<0||j.inseridos+j.existentes!==count)shadowFail_('ACK_INVALIDO');
 return j;
}
function shadowWrite_(dst,start,rows){
 const end=start+rows.length-1;
 if(end>dst.getMaxRows()||![start-1,end].includes(dst.getLastRow()))shadowFail_('DESTINO_DIVERGENTE');
 const range=dst.getRange(start,1,rows.length,rows[0].length),old=range.getValues();
 if(range.getFormulas().some(row=>row.some(Boolean)))shadowFail_('FORMULA_BLOQUEADA');
 const norm=v=>v instanceof Date?v.toISOString():String(v);
 const empty=old.every(row=>row.every(v=>v===''));
 if(!empty&&JSON.stringify(old.map(row=>row.map(norm)))!==JSON.stringify(rows.map(row=>row.map(norm))))shadowFail_('CONFLITO_DESTINO');
 if(empty){range.setValues(rows);SpreadsheetApp.flush();}
}
function shadowRun(){
 return shadowWithLock_(()=>{
  const props=PropertiesService.getScriptProperties();
  if(props.getProperty('SHADOW_ENABLED')!=='SIM')return 'DESABILITADO';
  try{
   const cfg=shadowConfig_(props),raw=props.getProperty('SHADOW_STATE');if(!raw)shadowFail_('NAO_INICIALIZADO');
   const state=JSON.parse(raw);let sent=0;
   // Validar os dois fluxos antes de escrever qualquer lote.
   const sheets={historico:shadowSheets_('historico',cfg.c.historico),novo:shadowSheets_('novo',cfg.c.novo)};
   for(const kind of ['historico','novo']){
    const s=state[kind],{src,dst}=sheets[kind],last=src.getLastRow();
    if(!s||!Number.isInteger(s.cursor)||s.cursor<1||!Number.isInteger(s.next)||s.next<2||(s.next-2)%SHADOW_SIZE!==0||last<s.cursor)shadowFail_('CURSOR_DIVERGENTE');
    if(s.pending&&(!Number.isInteger(s.pending.until)||s.pending.until<=s.cursor||s.pending.until>last))shadowFail_('PENDENCIA_DIVERGENTE');
    if(!s.pending&&last===s.cursor)continue;
    if(s.next+SHADOW_SIZE-2>SHADOW_LIMIT)shadowFail_('LIMITE_RETENCAO');
    if(!s.pending){s.pending={until:last};props.setProperty('SHADOW_STATE',JSON.stringify(state));}
    const rows=Array.from({length:SHADOW_SIZE},(_,i)=>shadowFixture_(kind,s.next-1+i));
    shadowWrite_(dst,s.next,rows);
    const ack=shadowSend_(cfg,shadowPayload_(kind,cfg.c[kind].target,cfg.c[kind].tab,s.next,rows));
    s.cursor=s.pending.until;s.pending=null;s.next+=SHADOW_SIZE;s.accepted+=ack.aceitos;s.duplicates+=ack.existentes;s.batches++;
    props.setProperty('SHADOW_STATE',JSON.stringify(state));sent+=ack.aceitos;
   }
   props.setProperty('SHADOW_HEALTH',JSON.stringify({status:'OK',at:new Date().toISOString(),accepted:sent}));return 'OK';
  }catch(e){const code=String(e.message||'');const safe=/^(ROTEAMENTO_BLOQUEADO|DESTINO_BLOQUEADO|SEGREDO_AUSENTE|ABA_BLOQUEADA|SCHEMA_ALTERADO|NAO_INICIALIZADO|CURSOR_DIVERGENTE|PENDENCIA_DIVERGENTE|LIMITE_RETENCAO|DESTINO_DIVERGENTE|FORMULA_BLOQUEADA|CONFLITO_DESTINO|ACK_INVALIDO|HTTP_[1-5][0-9]{2})$/.test(code)?code:'FALHA_INTERNA';props.setProperty('SHADOW_HEALTH',JSON.stringify({status:safe,at:new Date().toISOString()}));throw Error(safe);}
 });
}
function shadowInstallTrigger(){
 const props=PropertiesService.getScriptProperties();
 if(props.getProperty('SHADOW_ENABLED')!=='SIM'||!props.getProperty('SHADOW_STATE'))shadowFail_('INSTALACAO_BLOQUEADA');
 shadowPreflight();
 if(!ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='shadowRun'&&t.getEventType()===ScriptApp.EventType.CLOCK))ScriptApp.newTrigger('shadowRun').timeBased().everyMinutes(15).create();
}
function shadowDisable(){return shadowWithLock_(()=>{PropertiesService.getScriptProperties().setProperty('SHADOW_ENABLED','NAO');for(const t of ScriptApp.getProjectTriggers())if(t.getHandlerFunction()==='shadowRun'&&t.getEventType()===ScriptApp.EventType.CLOCK)ScriptApp.deleteTrigger(t);return 'DESABILITADO';});}
function shadowStatus(){const p=PropertiesService.getScriptProperties(),s=JSON.parse(p.getProperty('SHADOW_STATE')||'{}');return {enabled:p.getProperty('SHADOW_ENABLED')==='SIM',health:JSON.parse(p.getProperty('SHADOW_HEALTH')||'null'),flows:['historico','novo'].map(k=>({kind:k,batches:s[k]?.batches||0,accepted:s[k]?.accepted||0,duplicates:s[k]?.duplicates||0,pending:!!s[k]?.pending}))};}
