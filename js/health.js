'use strict';
// v0.33 — painel de leitura. A autorização e elegibilidade também são verificadas pelo banco.
window.SellerProHealth=Object.freeze({create(ctx){
 const {db,$,esc,when,isAdmin,getSession,currentView,isRefreshing,openForms,findForm,reload,showFormEntry,msg,modalAlert}=ctx;
 const names={'receber-formulario':'Recebimento de formulários','cadastro_automatico':'Cadastro automático','apps_script':'Google Apps Script','gerenciar-funcionarios':'Gerenciar funcionários','criar-funcionario':'Criar funcionário','definir-senha':'Definir senha'};
 const descriptions={FORM_OK:'Recebimento confirmado',FORM_001:'Requisição autenticada inválida',FORM_003:'Reenvio reconhecido sem nova inserção',FORM_004:'Conflito de identidade ou conteúdo; revisão manual',FORM_005:'Falha técnica no recebimento',CAD_OK:'Cadastro automático concluído',CAD_001:'Falha interna no cadastro automático',CAD_002:'Revisão manual necessária',CAD_RETRY:'Tentativa administrativa de reprocessamento',AUTH_OK:'Operação de conta concluída',AUTH_001:'Operação de conta rejeitada após autenticação',SYS_001:'Falha técnica na operação',PING_OK:'Verificação do Apps Script recebida'};
 const levels={sucesso:'Sucesso',informacao:'Informação',alerta:'Alerta',erro:'Erro'};
 const labels={sucesso:'good',informacao:'good',alerta:'warn',erro:'bad'};
 const eligible=x=>x?.origem_tipo==='novo'&&x.status==='pendente'&&!x.seller_id&&!x.loja_id&&!x.chamado_id&&(x.cadastro_status==='aguardando'||(x.cadastro_status==='revisao'&&x.cadastro_motivo==='Falha interna de cadastro automático; consulte os logs do banco'));
 const badge=(label,style)=>`<span class="sp33-state ${style}">${esc(label)}</span>`;
 let epoch=0,busy=false,retryBusy=false,page=0,cutoff=null,more=false,appliedFilters=null;
 const visible=()=>isAdmin()&&currentView()?.id==='view-saude'&&!document.hidden;
 const valid=(id,e)=>isAdmin()&&getSession()===id&&e===epoch;
 function clear(){epoch++;page=0;cutoff=null;more=false;appliedFilters=null;for(const id of ['healthMetrics','healthIntegrations','healthChart','healthAlerts','healthEvents','healthRetryNote','healthFeedback','healthEventsFeedback','healthBadge'])$(id).textContent='';$('healthBadge').classList.add('hidden');$('healthChecked').textContent='Não verificado';$('healthPage').textContent='Página 1';$('healthPrev').disabled=$('healthNext').disabled=true;}
 function paintSummary(data){
  const n=v=>v===null||v===undefined?'—':Number(v).toLocaleString('pt-BR');
  const metrics=[['Formulários recebidos · 24h',n(data.recebidos_24h),''],['Cadastros automáticos · 24h',n(data.cadastros_automaticos_24h),''],['Aguardando revisão',n(data.revisao),data.revisao?'sp33-amber':''],['Erros técnicos · 24h',n(data.erros_24h),data.erros_24h?'sp33-red':''],['Duração média Forms · 24h',data.duracao_media_ms==null?'—':n(data.duracao_media_ms)+' ms',''],['Sucesso Forms · 24h',data.taxa_sucesso_forms==null?'—':n(data.taxa_sucesso_forms)+'%','']];
  $('healthMetrics').innerHTML=metrics.map(([label,val,cls])=>`<div class="sp33-metric"><small>${esc(label)}</small><strong class="${cls}">${esc(val)}</strong></div>`).join('');
  const dbRow=`<div class="sp33-integration"><div><strong>Supabase Database</strong><small>Consulta administrativa respondida agora</small></div>${badge('Operacional','good')}</div>`;
  $('healthIntegrations').innerHTML=dbRow+(data.integracoes||[]).map(i=>{
   let state=['Não verificado','unknown'];
   const age=i.ultimo_evento?(new Date(data.verificado_em)-new Date(i.ultimo_evento))/3600000:Infinity;
   if(i.ultimo_evento){
    if(i.origem==='apps_script'&&age>8)state=['Atenção: verificação atrasada','warn'];
    else if(age>24)state=['Não verificado recentemente','unknown'];
    else if(i.nivel==='erro')state=['Falha no último evento','bad'];
    else if(i.nivel==='alerta')state=['Atenção','warn'];
    else state=['Último teste/operação OK','good'];
   }
   const extra=i.origem==='receber-formulario'?` · Último registro: ${when(data.ultimo_recebimento)}`:i.origem==='apps_script'&&!i.ultimo_evento?' · Verificação periódica ainda não observada':'';
   return `<div class="sp33-integration"><div><strong>${esc(names[i.origem]||i.origem)}</strong><small>Último evento: ${esc(when(i.ultimo_evento))}${esc(extra)}</small><small>${esc(i.codigo?descriptions[i.codigo]||i.codigo:'Sem evento observado')} · Último sucesso: ${esc(when(i.ultimo_sucesso))}</small></div>${badge(...state)}</div>`;
  }).join('');
  const days=data.dias||[],max=Math.max(1,...days.map(x=>Number(x.total)||0));
  $('healthChart').innerHTML=days.map(d=>`<div class="sp33-bar-column" aria-label="${esc(d.dia)}: ${n(d.total)} formulários"><b>${n(d.total)}</b><div class="sp33-bar-track"><div class="sp33-bar" style="height:${Math.min(100,Math.max(0,100*Number(d.total)/max))}%"></div></div><span>${esc(String(d.dia).slice(8,10)+'/'+String(d.dia).slice(5,7))}</span></div>`).join('');
  $('healthRetryNote').textContent=`${n(data.reprocessaveis)} formulário(s) elegível(is) para nova tentativa técnica. Pendências de dados ou identidade exigem revisão manual na fila.`;
  const alerts=data.alertas||[];
  $('healthAlerts').innerHTML=alerts.length?alerts.map(a=>`<div class="sp33-alert"><div><strong>${esc(descriptions[a.codigo]||a.codigo)}</strong><small>${esc(names[a.origem]||a.origem)} · ${esc(a.codigo)} · último ${esc(when(a.ultimo))}</small></div>${badge(`${n(a.total)} ocorrência(s)`,'warn')}</div>`).join(''):'<p class="muted">Nenhum alerta ou erro registrado nesta janela.</p>';
  $('healthBadge').textContent=alerts.length===20?'20+':String(alerts.length);$('healthBadge').classList.toggle('hidden',!alerts.length);
  $('healthChecked').textContent='Consultado: '+when(data.verificado_em);
 }
 function paintEvents(rows){
  more=rows.length>50;
  $('healthEvents').innerHTML=rows.slice(0,50).map(e=>`<tr><td>${esc(when(e.ocorrido_em))}</td><td>${esc(names[e.origem]||e.origem)}</td><td>${badge(levels[e.nivel]||e.nivel,labels[e.nivel]||'unknown')}</td><td><strong>${esc(e.codigo)}</strong><div class="small muted">${esc(descriptions[e.codigo]||'Evento técnico')}</div></td><td><details class="sp33-event-detail"><summary>Detalhes</summary><small>Operação: ${esc(e.operacao)}</small><small>HTTP: ${esc(e.http_status??'—')} · ${esc(e.duracao_ms??'—')} ms</small><small>Inseridos: ${esc(e.inseridos??'—')} · existentes: ${esc(e.existentes??'—')}</small><small>Correlação: ${esc(e.correlacao)}</small></details></td></tr>`).join('')||'<tr><td colspan="5">Nenhum evento encontrado.</td></tr>';
  $('healthPage').textContent='Página '+(page+1);$('healthEventsFeedback').textContent=`${Math.min(50,rows.length)} evento(s) nesta página`;
 }
 async function load({summary=true,reset=false,keepFilters=false}={}){
  if(!isAdmin()||busy)return false;
  const filters=(!appliedFilters||(reset&&!keepFilters))?{days:Number($('healthPeriod').value),origin:$('healthOrigin').value,level:$('healthLevel').value,code:$('healthCode').value.trim().toUpperCase()}:appliedFilters;
  const {days,origin,level,code}=filters;
  if(![1,7,30,90].includes(days)||!(/^([A-Z0-9_]{1,24})?$/.test(code))){$('healthEventsFeedback').textContent='Use um código técnico válido, por exemplo FORM_004.';return false;}
  if(reset||!cutoff){page=0;cutoff=new Date().toISOString();appliedFilters=filters;}
  const id=getSession(),e=epoch;
  busy=true;$('healthPrev').disabled=$('healthNext').disabled=true;
  $('healthFeedback').classList.remove('error');$('healthFeedback').textContent='Consultando monitoramento…';
  try{
   const from=new Date(Date.parse(cutoff)-days*86400000).toISOString();
   let query=db.from('eventos_sistema').select('id,ocorrido_em,origem,operacao,nivel,codigo,duracao_ms,http_status,inseridos,existentes,correlacao').gte('ocorrido_em',from).lte('ocorrido_em',cutoff).order('ocorrido_em',{ascending:false}).order('id',{ascending:false});
   if(origin)query=query.eq('origem',origin);if(level)query=query.eq('nivel',level);if(code)query=query.eq('codigo',code);
   const [s,ev]=await Promise.all([summary?db.rpc('sp33_saude'):Promise.resolve(null),query.range(page*50,page*50+50)]);
   if(!valid(id,e))return false;
   if(s?.error)throw s.error;if(ev.error)throw ev.error;
   if(s){if(!s.data||!Array.isArray(s.data.integracoes))throw Error('Resposta de saúde inválida');paintSummary(s.data);}
   paintEvents(ev.data||[]);$('healthFeedback').textContent='Monitoramento atualizado.';return true;
  }catch(err){if(valid(id,e)){const status=err?.code==='42501'?'Acesso administrativo não confirmado.':'Não foi possível consultar o monitoramento. O estado atual das integrações não foi confirmado.';clear();$('healthFeedback').classList.add('error');$('healthFeedback').textContent=status;$('healthChecked').textContent='Consulta indisponível';}return false;}
  finally{busy=false;if(isAdmin()&&getSession()===id){$('healthPrev').disabled=page===0;$('healthNext').disabled=!more;}}
 }
 function retryMarkup(x){return eligible(x)?`<div class="sp33-retry"><strong>Recuperação de falha técnica</strong><p class="muted small">Nova tentativa de cadastro a partir da resposta original, sem abrir ticket. Conflitos e dados inválidos continuam em revisão manual.</p><button type="button" class="button-secondary" data-sp33-retry="${esc(x.id)}">Reprocessar cadastro automático</button><p id="healthRetryFeedback" class="feedback" role="status"></p></div>`:'';}
 async function retry(button){
  const id=button.dataset.sp33Retry,x=findForm(id);if(!isAdmin()||retryBusy||isRefreshing()||!eligible(x)||!button.isConnected)return;
  if(!window.confirm('Reprocessar o cadastro automático deste formulário? A resposta original será preservada e nenhum ticket será aberto.'))return;
  const session=getSession();retryBusy=true;button.disabled=true;button.textContent='Reprocessando…';
  const feedback=$('healthRetryFeedback');if(feedback)feedback.textContent='Consultando o banco…';
  try{
   const {data,error}=await db.rpc('sp33_reprocessar',{p_entrada_id:id});if(error)throw error;
   if(!isAdmin()||getSession()!==session)return;
   const text=data?.resultado==='automatico'?'Cadastro concluído. Confira os vínculos e prossiga para o ticket.':data?.resultado==='revisao'?'Tentativa concluída: ainda há dados a revisar manualmente.':data?.resultado==='erro_contido'?'A tentativa encontrou uma falha técnica. Consulte Saúde do sistema.':'Tentativa registrada; confira a fila.';
   const ok=await reload();if(!isAdmin()||getSession()!==session)return;
   if(ok&&button.isConnected){showFormEntry(id);modalAlert(text,data?.resultado==='erro_contido');}else msg(text+(ok?'':' A atualização da fila falhou; use Atualizar.'),!ok||data?.resultado==='erro_contido');
  }catch(err){if(isAdmin()&&getSession()===session&&button.isConnected){if(feedback){feedback.classList.add('error');feedback.textContent=err?.code==='55P03'?'Outra tentativa está em execução. Atualize antes de tentar novamente.':err?.code==='22023'?'Registro não elegível. Atualize a fila e revise manualmente.':'Não foi possível confirmar o reprocessamento. Atualize a fila antes de tentar novamente.';}}}
  finally{retryBusy=false;if(button.isConnected){button.disabled=false;button.textContent='Reprocessar cadastro automático';}}
 }
 $('healthForms').onclick=()=>{if(isAdmin()&&!isRefreshing())openForms();};
 $('healthFilters').onsubmit=e=>{e.preventDefault();if(!busy&&!isRefreshing())load({reset:true});};
 $('healthPrev').onclick=()=>{if(!busy&&page>0&&!isRefreshing()){page--;load({summary:false});}};
 $('healthNext').onclick=()=>{if(!busy&&more&&!isRefreshing()){page++;load({summary:false});}};
 document.addEventListener('click',e=>{const b=e.target.closest('[data-sp33-retry]');if(b)retry(b);});
 // Não consulta abas ocultas nem dispara consultas concorrentes. Preserva página durante leitura.
 window.setInterval(()=>{if(window.SellerProHorario.emExpediente()&&visible()&&!busy&&!isRefreshing()&&page===0)load({reset:true,keepFilters:true});},window.SellerProHorario.intervalo);
 return Object.freeze({clear,open:()=>load({reset:true}),refresh:()=>load({reset:true}),retryMarkup});
}});
