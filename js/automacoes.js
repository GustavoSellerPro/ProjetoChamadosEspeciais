'use strict';
window.SellerProAutomacoes=Object.freeze({create:function(ctx){
 const {db,$,esc,when,isAdmin,getSession,currentView,switchView,showCase,showStore,showPerson,showFormEntry,closeModal,getCases,msg}=ctx;
 const safe=v=>esc(v??'—'), dt=v=>v?String(v).slice(0,10).split('-').reverse().join('/'):'—';
 const active=()=>isAdmin()&&!!getSession()&&!$('appShell').classList.contains('hidden');
 const good=(s,e)=>active()&&getSession()===s&&e===epoch;
 const feedback=(id,m,b=false)=>{const n=$(id);n.textContent=m;n.classList.toggle('error',b)};
 const names={sem_ticket:'Chamado ativo sem ticket',sem_tratativa:'Chamado ativo sem tratativas',antigo:'Chamado com 30 dias ou mais',mcid_ausente:'Loja sem MCID (pode ser provisória)',revisao_forms:'Formulário aguardando revisão',email_duplicado:'Possível pessoa duplicada por e-mail',mcid_duplicado:'Possível loja duplicada por MCID'};
 const kinds={idade:'Antiguidade',cobranca:'Cobrança Amazon',conferencia:'Conferência diária'};
 const metrics=[['ativos','Chamados ativos','operacional'],['conferencias','Conferências pendentes','operacional'],['cobrancas','Cobranças necessárias','operacional'],['novos_formularios','Formulários recebidos hoje','formularios'],['antigos','Chamados com 30+ dias','operacional'],['revisao','Cadastros em revisão','formularios']];
 let epoch=0,loadN=0,modelN=0,diagN=0,histN=0,generateN=0,writing=false,models=[],selected=null,caseId='',diagPage=0,historyPage=0,diagTotal=0,historyTotal=0,last=null;
 const tableEmpty=(n,t)=>'<tr><td colspan="'+n+'">'+safe(t)+'</td></tr>';
 const btn=(label,attr,val)=>'<button type="button" class="button-secondary" '+attr+'="'+safe(val)+'">'+safe(label)+'</button>';
 function clear(){epoch++;loadN++;modelN++;diagN++;histN++;generateN++;writing=false;models=[];selected=null;caseId='';diagPage=historyPage=diagTotal=historyTotal=0;last=null;
  $('sp35Dashboard').classList.add('hidden');
  for(const id of ['sp35DashboardMetrics','sp35DashboardStatus','sp35Metrics','sp35Summary','sp35SummaryHistory','sp35Checklist','sp35DiagCounts','sp35DiagRows','sp35DiagPage','sp35Models','sp35ModelSelect','sp35CaseSelect','sp35RunRows','sp35RunStatus','sp35HistoryRows','sp35HistoryPage','sp35Feedback','sp35ModelFeedback','sp35DraftFeedback','sp35DiagFeedback','sp35HistoryFeedback'])$(id).textContent='';
  $('sp35Draft').value='';$('sp35ModelName').value='';$('sp35ModelBody').value='';$('sp35ModelDest').value='Amazon';$('sp35ModelActive').checked=true;$('sp35ModelEditTitle').textContent='Novo modelo';
  $('sp35DiagKind').value='sem_ticket';$('sp35CaseSearch').value='';for(const id of ['sp35Copy','sp35DiagPrev','sp35DiagNext','sp35HistoryPrev','sp35HistoryNext'])$(id).disabled=true;
 }
 function metricHtml(s){return metrics.map(m=>'<button class="sp33-metric sp35-metric" type="button" data-sp35-view="'+m[2]+'"><small>'+safe(m[1])+'</small><strong>'+safe(s[m[0]]??0)+'</strong></button>').join('')}
 function checklist(s){
  const rows=[['Conferir chamados ativos',s.dia_util?s.conferencias===0:null,s.dia_util?(s.conferidos+'/'+s.ativos+' conferidos'):'Dia não útil','operacional'],['Realizar cobranças necessárias',s.cobrancas===0,s.cobrancas+' pendentes','operacional'],['Analisar formulários da fila',s.formularios_pendentes===0,s.formularios_pendentes+' pendentes','formularios'],['Revisar pendências cadastrais',s.revisao===0,s.revisao+' pendentes','formularios'],['Verificar erros técnicos registrados',s.erros_24h===0,s.erros_24h+' erros nas últimas 24h','saude']];
  const applicable=rows.filter(x=>x[1]!==null),done=applicable.filter(x=>x[1]).length;
  $('sp35Checklist').innerHTML='<p><strong>'+done+' de '+applicable.length+' condições atendidas</strong> · calculado pelo sistema</p><progress max="'+applicable.length+'" value="'+done+'"></progress>'+rows.map(x=>'<div class="sp33-alert"><div><strong>'+safe(x[0])+'</strong><small>'+safe(x[2])+'</small></div><span class="sp33-state '+(x[1]===null?'unknown':x[1]?'good':'warn')+'">'+(x[1]===null?'Dispensada':x[1]?'Em dia':'Pendente')+'</span>'+btn('Abrir','data-sp35-view',x[3])+'</div>').join('');
 }
 function draw(p){
  last=p;const s=p.atual;const html=metricHtml(s);
  $('sp35Dashboard').classList.remove('hidden');$('sp35DashboardMetrics').innerHTML=html;$('sp35Metrics').innerHTML=html;
  const stamp=p.resumo?'Resumo do dia gerado em '+when(p.resumo.gerado_em):s.dia_util?'Resumo das 08h ainda não registrado.':'Dia não útil: sem resumo agendado.';
  $('sp35DashboardStatus').textContent=dt(s.hoje)+' · '+stamp+' · Indicadores atuais';
  $('sp35Summary').innerHTML='<p>'+safe(stamp)+'</p>'+(p.resumo?'<p class="muted">Retrato inicial: '+safe(p.resumo.indicadores.ativos)+' ativos · '+safe(p.resumo.indicadores.conferencias)+' conferências pendentes · '+safe(p.resumo.indicadores.cobrancas)+' cobranças · '+safe(p.resumo.indicadores.formularios_pendentes)+' formulários pendentes.</p>':'');
  $('sp35SummaryHistory').innerHTML=p.resumos.map(r=>'<tr><td>'+dt(r.dia)+'</td><td>'+safe(when(r.gerado_em))+'</td><td>'+safe(r.indicadores.ativos)+'</td><td>'+safe(r.indicadores.conferencias)+'</td><td>'+safe(r.indicadores.cobrancas)+'</td><td>'+safe(r.indicadores.formularios_pendentes)+'</td></tr>').join('')||tableEmpty(6,'Nenhum resumo registrado.');
  checklist(s);
  $('sp35DiagCounts').innerHTML=Object.entries(names).map(([k,v])=>'<button type="button" class="sp33-metric sp35-metric" data-sp35-diag="'+k+'"><small>'+safe(v)+'</small><strong>'+safe(s.diagnosticos[k]||0)+'</strong></button>').join('');
  const elapsed=p.ultimo_sucesso?(Date.now()-new Date(p.ultimo_sucesso).getTime())/60000:Infinity;
  $('sp35RunStatus').textContent='Último sucesso: '+(p.ultimo_sucesso?when(p.ultimo_sucesso):'Não registrado')+' · '+(elapsed>45?'Verifique a rotina (mais de 45 min sem sucesso).':'Execução recente.')+' · '+p.alertas_persistidos+' alertas ativos registrados.';
  $('sp35RunRows').innerHTML=p.execucoes.map(x=>'<tr><td>'+safe(when(x.iniciado_em))+'</td><td><span class="sp33-state '+(x.estado==='sucesso'?'good':x.estado==='erro'?'bad':'warn')+'">'+safe(x.estado)+'</span></td><td>'+safe(x.resumo_gerado?'Sim':'Não')+'</td><td>'+safe(x.novos_alertas)+'</td><td>'+safe(x.alertas_ativos)+'</td><td>'+safe(x.codigo_erro||'—')+'</td></tr>').join('')||tableEmpty(6,'Nenhuma execução registrada.');
 }
 async function load(){
  if(!active())return false;const s=getSession(),e=epoch,n=++loadN;
  try{const {data,error}=await db.rpc('sp35_painel');if(!good(s,e)||n!==loadN)return false;if(error)throw error;draw(data);feedback('sp35Feedback','Indicadores atualizados.');return true}
  catch(err){if(good(s,e)&&n===loadN){feedback('sp35Feedback','Falha ao consultar automações: '+err.message,true);$('sp35Dashboard').classList.remove('hidden');$('sp35DashboardStatus').textContent='Resumo indisponível.';$('sp35DashboardMetrics').textContent='';$('sp35RunStatus').textContent='Monitoramento indisponível.';}return false}
 }
 async function diagnostics(){
  if(!active())return false;const s=getSession(),e=epoch,n=++diagN,kind=$('sp35DiagKind').value;
  try{const {data,error}=await db.rpc('sp35_diagnostico',{p_tipo:kind,p_pagina:diagPage});if(!good(s,e)||n!==diagN)return false;if(error)throw error;diagTotal=data.total;$('sp35DiagRows').innerHTML=data.registros.map(x=>'<tr><td>'+safe(x.descricao)+'</td><td>'+safe(names[x.tipo])+'</td><td><button type="button" class="button-secondary" data-sp35-record="'+safe(x.registro_id)+'" data-sp35-target="'+safe(x.destino)+'">Abrir</button></td></tr>').join('')||tableEmpty(3,'Nenhum registro neste filtro.');
   $('sp35DiagPage').textContent='Página '+(diagPage+1)+' de '+Math.max(1,Math.ceil(diagTotal/50))+' · '+diagTotal+' registros';$('sp35DiagPrev').disabled=diagPage===0;$('sp35DiagNext').disabled=(diagPage+1)*50>=diagTotal;feedback('sp35DiagFeedback','Somente diagnóstico; nenhum cadastro alterado.');return true}
  catch(err){if(good(s,e)&&n===diagN)feedback('sp35DiagFeedback',err.message,true);return false}
 }
 async function history(){
  if(!active())return false;const s=getSession(),e=epoch,n=++histN;
  try{const {data,error}=await db.rpc('sp35_historico_alertas',{p_pagina:historyPage});if(!good(s,e)||n!==histN)return false;if(error)throw error;historyTotal=data.total;
   $('sp35HistoryRows').innerHTML=data.registros.map(x=>'<tr><td>'+safe(kinds[x.tipo])+'<small>'+safe(x.titulo||(x.tipo==='conferencia'?'Equipe':'Caso não disponível'))+'</small></td><td>'+safe(when(x.detectado_em))+'</td><td>'+safe(x.ativo?'Ativo':'Encerrado')+'</td><td>'+safe(x.lido?'Lido':'Não lido')+'</td><td>'+(x.chamado_id?btn('Abrir','data-sp35-record',x.chamado_id):'—')+'</td></tr>').join('')||tableEmpty(5,'Nenhum alerta persistido.');
   $('sp35HistoryPage').textContent='Página '+(historyPage+1)+' de '+Math.max(1,Math.ceil(historyTotal/50));$('sp35HistoryPrev').disabled=historyPage===0;$('sp35HistoryNext').disabled=(historyPage+1)*50>=historyTotal;feedback('sp35HistoryFeedback','Alertas ativos podem ser marcados como lidos na lista acima.');return true}
  catch(err){if(good(s,e)&&n===histN)feedback('sp35HistoryFeedback',err.message,true);return false}
 }
 function renderCases(){
  const q=$('sp35CaseSearch').value.trim().toLowerCase();const all=getCases();const matched=all.filter(c=>!q||String(c.titulo||'').toLowerCase().includes(q)||String(c.id).replaceAll('-','').includes(q.replaceAll('-','')));
  const list=matched.slice(0,200);if(caseId&&!list.some(c=>c.id===caseId)){const c=all.find(c=>c.id===caseId);if(c)list.unshift(c)}
  $('sp35CaseSelect').innerHTML='<option value="">Selecione um chamado</option>'+list.map(c=>'<option value="'+safe(c.id)+'">'+safe(c.titulo)+' · '+safe(String(c.id).slice(0,8))+'</option>').join('');
  $('sp35CaseSelect').value=caseId;
 }
 function invalidate(){generateN++;$('sp35Draft').value='';$('sp35Copy').disabled=true;feedback('sp35DraftFeedback','Gere uma mensagem para o chamado selecionado.')}
 function drawModels(){
  const current=$('sp35ModelSelect').value;
  $('sp35ModelSelect').innerHTML='<option value="">Selecione um modelo</option>'+models.filter(m=>m.ativo).map(m=>'<option value="'+safe(m.id)+'">'+safe(m.nome)+' · '+safe(m.destino)+'</option>').join('');
  if(models.some(m=>m.id===current&&m.ativo))$('sp35ModelSelect').value=current;
  $('sp35Models').innerHTML=models.map(m=>'<tr><td>'+safe(m.nome)+'</td><td>'+safe(m.destino)+'</td><td>'+safe(m.ativo?'Ativo':'Desativado')+'</td><td>'+btn('Editar','data-sp35-model',m.id)+'</td></tr>').join('')||tableEmpty(4,'Nenhum modelo cadastrado.');
 }
 async function loadModels(){
  if(!active())return false;const s=getSession(),e=epoch,n=++modelN;
  try{const {data,error}=await db.from('sp35_modelos').select('id,nome,destino,corpo,ativo,atualizado_em').order('nome').limit(500);if(!good(s,e)||n!==modelN)return false;if(error)throw error;models=data;drawModels();return true}catch(err){if(good(s,e)&&n===modelN)feedback('sp35ModelFeedback',err.message,true);return false}
 }
 function editModel(id){const m=models.find(x=>x.id===id);selected=m?.id||null;$('sp35ModelEditTitle').textContent=m?'Editar modelo':'Novo modelo';$('sp35ModelName').value=m?.nome||'';$('sp35ModelDest').value=m?.destino||'Amazon';$('sp35ModelBody').value=m?.corpo||'';$('sp35ModelActive').checked=m?.ativo??true;feedback('sp35ModelFeedback','')}
 async function saveModel(e){
  e.preventDefault();if(!active()||writing)return;const s=getSession(),ep=epoch;const payload={nome:$('sp35ModelName').value.trim(),destino:$('sp35ModelDest').value,corpo:$('sp35ModelBody').value,ativo:$('sp35ModelActive').checked};
  if(!payload.nome||!payload.corpo.trim()){feedback('sp35ModelFeedback','Informe nome e texto.',true);return}
  const allowed=['seller','loja','mcid','ticket','titulo','ultima_comunicacao'];const unknown=[...payload.corpo.matchAll(/\{\{([^{}]+)\}\}/g)].map(x=>x[1].trim()).filter(x=>!allowed.includes(x));if(unknown.length){feedback('sp35ModelFeedback','Variável desconhecida: '+unknown.join(', '),true);return}
  writing=true;$('sp35SaveModel').disabled=true;
  try{const q=selected?await db.from('sp35_modelos').update(payload).eq('id',selected).select('id').single():await db.from('sp35_modelos').insert(payload).select('id').single();if(!good(s,ep))return;if(q.error)throw q.error;editModel(null);await loadModels();feedback('sp35ModelFeedback','Modelo salvo e alteração auditada.');}
  catch(err){if(good(s,ep))feedback('sp35ModelFeedback',err.message,true)}finally{if(epoch===ep){writing=false;$('sp35SaveModel').disabled=false}}
 }
 async function generate(){
  if(!active())return;const s=getSession(),e=epoch,n=++generateN,m=models.find(x=>x.id===$('sp35ModelSelect').value&&x.ativo),cid=$('sp35CaseSelect').value;
  $('sp35Copy').disabled=true;$('sp35Draft').value='';
  if(!m||!cid){feedback('sp35DraftFeedback','Selecione um chamado e um modelo.',true);return}
  try{const {data,error}=await db.rpc('sp35_contexto',{p_id:cid});if(!good(s,e)||n!==generateN)return;if(error)throw error;if(!data)throw Error('Chamado não encontrado.');
   const vars={...data,ultima_comunicacao:data.ultima_comunicacao?when(data.ultima_comunicacao):null};let missing=new Set();
   const text=m.corpo.replace(/\{\{([^{}]+)\}\}/g,(_,k)=>{k=k.trim();const v=Object.hasOwn(vars,k)?vars[k]:null;if(v==null||String(v).trim()===''){missing.add(k);return '[preencher '+k+']'}return String(v)});
   $('sp35Draft').value=text;$('sp35Copy').disabled=false;feedback('sp35DraftFeedback',missing.size?'Revise os campos ausentes: '+[...missing].join(', ')+'.':'Mensagem preparada. Revise antes de enviar. Nenhuma tratativa registrada.',missing.size>0);
  }catch(err){if(good(s,e)&&n===generateN)feedback('sp35DraftFeedback',err.message,true)}
 }
 async function copy(){if(!active()||!$('sp35Draft').value.trim())return;const s=getSession(),e=epoch;try{await navigator.clipboard.writeText($('sp35Draft').value);if(good(s,e))feedback('sp35DraftFeedback','Copiado. O envio e o registro da tratativa continuam manuais.')}catch(err){if(good(s,e)){$('sp35Draft').focus();$('sp35Draft').select();feedback('sp35DraftFeedback','Não foi possível copiar automaticamente. Use Ctrl+C.',true)}}}
 async function open(){if(!active())return false;renderCases();const r=await Promise.all([load(),loadModels(),diagnostics()]);return r.every(Boolean)}
 function fromCase(id){caseId=id;closeModal();switchView('automacoes');renderCases();invalidate();$('sp35Generator').scrollIntoView({block:'start'})}
 $('sp35CaseSearch').oninput=renderCases;$('sp35CaseSelect').onchange=()=>{caseId=$('sp35CaseSelect').value;invalidate()};$('sp35ModelSelect').onchange=invalidate;$('sp35Generate').onclick=generate;$('sp35Copy').onclick=copy;
 $('sp35Draft').oninput=()=>{$('sp35Copy').disabled=!$('sp35Draft').value.trim()};
 $('sp35NewModel').onclick=()=>editModel(null);$('sp35ModelForm').onsubmit=saveModel;
 $('sp35DiagKind').onchange=()=>{diagPage=0;diagnostics()};$('sp35DiagPrev').onclick=()=>{if(diagPage>0){diagPage--;diagnostics()}};$('sp35DiagNext').onclick=()=>{if((diagPage+1)*50<diagTotal){diagPage++;diagnostics()}};
 $('sp35HistoryPrev').onclick=()=>{if(historyPage>0){historyPage--;history()}};$('sp35HistoryNext').onclick=()=>{if((historyPage+1)*50<historyTotal){historyPage++;history()}};
 document.addEventListener('click',e=>{if(!active())return;
  const v=e.target.closest('[data-sp35-view]');if(v){switchView(v.dataset.sp35View);return}
  const c=e.target.closest('[data-sp35-case]');if(c){fromCase(c.dataset.sp35Case);return}
  const m=e.target.closest('[data-sp35-model]');if(m){editModel(m.dataset.sp35Model);$('sp35ModelForm').scrollIntoView({block:'start'});return}
  const g=e.target.closest('[data-sp35-diag]');if(g){$('sp35DiagKind').value=g.dataset.sp35Diag;diagPage=0;diagnostics();return}
  const r=e.target.closest('[data-sp35-record]');if(r){const fn={caso:showCase,loja:showStore,pessoa:showPerson,formulario:showFormEntry}[r.dataset.sp35Target||'caso'];if(fn)fn(r.dataset.sp35Record);}
 });
 window.setInterval(()=>{if(active()&&!document.hidden){const id=currentView()?.id;if(['view-dashboard','view-saude','view-automacoes'].includes(id))load();if(id==='view-operacional')history()}},60000);
 return Object.freeze({clear,open,refresh:open,load,history,fromCase});
}});
