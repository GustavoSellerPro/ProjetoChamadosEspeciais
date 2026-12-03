'use strict';
// v0.34 — gestão compartilhada.
window.SellerProOperacional=Object.freeze({create:function(ctx){
 const {db,$,esc,when,isAdmin,getSession,currentView,switchView,showCase,msg}=ctx;
 const safe=v=>esc(v??'—'), date=v=>v?String(v).slice(0,10).split('-').reverse().join('/'):'—';
 const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const shift=(d,n)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)};
 const badge=(v,c)=>'<span class="sp33-state '+c+'">'+safe(v)+'</span>';
 const btn=(v,a,x,off=false)=>'<button type="button" class="button-secondary" '+a+'="'+safe(x)+'" '+(off?'disabled':'')+'>'+safe(v)+'</button>';
 let epoch=0,seq=0,alertSeq=0,writeBusy=false,filter='todos',search='',page=0,alertPage=0,readPage=0,from=null,to=null,last=null,notice=null;
 const active=()=>isAdmin()&&!!getSession()&&!$('appShell').classList.contains('hidden'), visible=()=>active()&&currentView()?.id==='view-operacional';
 const valid=(id,e)=>active()&&getSession()===id&&epoch===e;
 function feedback(id,message,error=false){const n=$(id);if(n){n.textContent=message;n.classList.toggle('error',error)}}
 function clear(){epoch++;seq++;alertSeq++;writeBusy=false;filter='todos';search='';page=alertPage=readPage=0;from=to=last=notice=null;
  for(const id of ['sp34Metrics','sp34Rows','sp34Prod','sp34Alerts','sp34ReadAlerts','sp34NewCount','sp34ReadCount','sp34ReadPage','sp34AlertFeedback','sp34Holidays','sp34CalendarInfo','sp34Page','sp34AlertPage','sp34Feedback','sp34HolidayFeedback','sp34ProdTotal'])$(id).textContent='';
  $('sp34Bell').classList.add('hidden');$('sp34BellCount').textContent='';$('sp34Search').value='';$('sp34Filter').value='todos';$('sp34From').value='';$('sp34To').value='';$('sp34Period').value='hoje';
  for(const id of ['sp34Prev','sp34Next','sp34AlertPrev','sp34AlertNext','sp34ReadPrev','sp34ReadNext'])$(id).disabled=true;$('sp34NewCount').classList.add('hidden');$('sp34ReadGroup').open=false;
 }
 function bell(data){$('sp34Bell').classList.remove('hidden');$('sp34BellCount').textContent=String(data.total_novas);$('sp34BellCount').classList.toggle('hidden',!data.total_novas);$('sp34Bell').setAttribute('aria-label','Notificações: '+data.total_novas+' não lidas')}
 const metrics=[['ativos','Chamados ativos','todos'],['conferidos','Conferidos hoje','conferidos'],['pendentes','Conferências pendentes','conferencia'],['cobrancas','Cobranças necessárias','cobranca'],['antigos','Abertos há 30 dias ou mais','antigos'],['enviadas_hoje','Tratativas enviadas hoje','prod']];
 function ticketMarkup(c){const ids=Array.isArray(c.tickets)?c.tickets:[];return ids.length?ids.map((id,i)=>'<button type="button" class="link-button sp34-ticket" data-sp34-open="'+safe(c.id)+'" title="Abrir detalhes do chamado">#'+safe(String(id).replace(/^#+/,''))+'</button>'+(i===0&&ids.length>1?'<small>Mais recente</small>':'')).join(''):'<span class="muted">Sem ticket vinculado</span>'}
 function row(c){
  const review=c.conferido_hoje?badge('Conferido','good'):c.dia_util?badge('Pendente','warn'):badge('Dia não útil','unknown');
  const due=c.status==='Aguardando Amazon'?badge(c.cobranca_pendente?'Cobrar agora':date(c.proxima_cobranca),c.cobranca_pendente?'bad':'good')+'<small>'+safe(c.base_cobranca)+'</small>':badge('Aguarda seller','unknown');
  return '<tr><td class="sp34-ticket-cell">'+ticketMarkup(c)+'</td><td><button class="link-button" data-sp34-open="'+safe(c.id)+'">'+safe(c.titulo)+'</button><small>'+safe(c.status)+' · '+safe(c.dias_aberto)+' dias'+(c.antigo?' · 30+':'')+'</small></td><td>'+review+'<small>'+safe(c.conferido_por||'Sem conferência')+(c.conferido_em?' · '+safe(when(c.conferido_em)):'')+'</small></td><td>'+due+'<small>Último contato: '+safe(c.ultima_comunicacao?when(c.ultima_comunicacao):'Não registrado')+'</small></td><td>'+safe(c.ultimo_analista||'Sem autoria registrada')+'<small>'+safe(c.ultima_origem||'Sem tratativa')+(c.ultima_tratativa?' · '+safe(when(c.ultima_tratativa)):'')+'</small></td><td>'+btn(c.conferido_hoje?'Conferido':'Confirmar conferência','data-sp34-confirm',c.id,!c.dia_util||c.conferido_hoje)+'</td></tr>';
 }
 function draw(d){
  last=d;$('sp34CalendarInfo').textContent=date(d.hoje)+' · '+(d.dia_util?'Dia útil de conferência':'Dia não útil: conferência dispensada')+' · '+d.conferidos+'/'+d.ativos+' conferidos hoje';
  $('sp34Metrics').innerHTML=metrics.map(m=>'<button type="button" class="sp33-metric sp34-metric" data-sp34-filter="'+m[2]+'"><small>'+m[1]+'</small><strong>'+safe(d[m[0]])+'</strong></button>').join('');
  $('sp34Rows').innerHTML=d.casos.map(row).join('')||'<tr><td colspan="6">Nenhum chamado encontrado.</td></tr>';
  $('sp34Page').textContent='Página '+(page+1)+' de '+Math.max(1,Math.ceil(d.total/50))+' · '+d.total+' chamado(s)';$('sp34Prev').disabled=page===0;$('sp34Next').disabled=(page+1)*50>=d.total;
  $('sp34ProdTotal').textContent=d.produtividade.reduce((n,x)=>n+Number(x.total),0)+' tratativa(s) enviadas no período';
  $('sp34Prod').innerHTML=d.produtividade.map(x=>'<tr><td>'+safe(x.nome)+'</td><td>'+safe(x.total)+'</td></tr>').join('')||'<tr><td colspan="2">Nenhuma tratativa enviada no período.</td></tr>';
  if(!$('sp34From').value)$('sp34From').value=d.hoje;if(!$('sp34To').value)$('sp34To').value=d.hoje;
 }
 function noticeRow(x){const kind=({idade:'Chamado há 30 dias ou mais',cobranca:'Cobrança à Amazon necessária',conferencia:'Conferências pendentes'})[x.tipo]||'Notificação';return '<div class="sp33-alert sp34-notification '+(x.lido?'is-read':'is-new')+'"><div><strong>'+safe(kind)+'</strong><small>'+safe(x.titulo)+(x.data_referencia?' · Referência: '+safe(date(x.data_referencia)):'')+'</small><small>Detectada em '+safe(when(x.detectado_em))+(x.lido_em?' · Lida em '+safe(when(x.lido_em)):'')+'</small>'+badge(x.ativo?'Pendência ativa':'Pendência encerrada',x.ativo?'warn':'good')+'</div><div class="sp34-notification-actions">'+(x.chamado_id?btn('Abrir chamado','data-sp34-open',x.chamado_id):x.tipo==='conferencia'&&x.ativo?btn('Ver fila','data-sp34-filter','conferencia'):'')+(x.lido?'':btn('Marcar como lida','data-sp34-read',x.chave))+'</div></div>'}
 function drawNotices(d){notice=d;bell(d);$('sp34NewCount').textContent=String(d.total_novas);$('sp34NewCount').classList.toggle('hidden',!d.total_novas);$('sp34ReadCount').textContent='('+d.total_lidas+')';
  $('sp34Alerts').innerHTML=d.novas.map(noticeRow).join('')||'<p>Nenhuma notificação nova.</p>';
  $('sp34ReadAlerts').innerHTML=d.lidas.map(noticeRow).join('')||'<p>Nenhuma notificação lida.</p>';
  $('sp34AlertPage').textContent='Página '+(alertPage+1)+' de '+Math.max(1,Math.ceil(d.total_novas/50));$('sp34AlertPrev').disabled=alertPage===0;$('sp34AlertNext').disabled=(alertPage+1)*50>=d.total_novas;
  $('sp34ReadPage').textContent='Página '+(readPage+1)+' de '+Math.max(1,Math.ceil(d.total_lidas/50));$('sp34ReadPrev').disabled=readPage===0;$('sp34ReadNext').disabled=(readPage+1)*50>=d.total_lidas;
 }
 async function loadNotices(countOnly=false){if(!active())return false;const id=getSession(),e=epoch,n=++alertSeq;try{const {data,error}=await db.rpc('sp35_notificacoes',{p_novas:alertPage,p_lidas:readPage,p_somente_contagem:countOnly});if(!valid(id,e)||n!==alertSeq)return false;if(error)throw error;if(countOnly){bell(data);return true}const maxNew=Math.max(0,Math.ceil(data.total_novas/50)-1),maxRead=Math.max(0,Math.ceil(data.total_lidas/50)-1);if(alertPage>maxNew||readPage>maxRead){alertPage=Math.min(alertPage,maxNew);readPage=Math.min(readPage,maxRead);return loadNotices()}drawNotices(data);feedback('sp34AlertFeedback','Notificações atualizadas.');return true}catch(err){if(valid(id,e)&&n===alertSeq){feedback('sp34AlertFeedback','Falha ao consultar notificações: '+err.message,true);if(countOnly)$('sp34BellCount').classList.add('hidden');}return false}}
 async function load(badgeOnly=false){
  if(!active())return false;if(badgeOnly)return loadNotices(true);const id=getSession(),e=epoch,n=++seq;
  if(!badgeOnly)feedback('sp34Feedback','Atualizando…');
  try{const {data,error}=await db.rpc('sp34_painel',{p_filtro:filter,p_pagina:page,p_busca:search,p_inicio:from,p_fim:to,p_alerta_pagina:0});
   if(!valid(id,e)||n!==seq)return false;if(error)throw error;
   draw(data);feedback('sp34Feedback','Atualizado às '+new Date().toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo'}));return true;
  }catch(err){if(valid(id,e)&&n===seq&&!badgeOnly){feedback('sp34Feedback','Falha ao consultar: '+err.message,true);$('sp34Rows').textContent='';}return false;}
 }
 async function holidays(){if(!active())return;const id=getSession(),e=epoch;try{const {data,error}=await db.from('sp34_feriados').select('dia,descricao').gte('dia',shift(today(),-366)).order('dia').limit(200);if(!valid(id,e))return;if(error)throw error;$('sp34Holidays').innerHTML=data.map(x=>'<div class="list-line"><span>'+date(x.dia)+' · '+safe(x.descricao)+'</span>'+btn('Remover','data-sp34-holiday-delete',x.dia)+'</div>').join('')||'<p>Nenhuma data adicional cadastrada.</p>';}catch(err){if(valid(id,e))feedback('sp34HolidayFeedback',err.message,true)}}
 async function open(){if(!active())return false;await holidays();const result=await Promise.all([load(),loadNotices()]);return result.every(Boolean);}
 function caseMarkup(c){return ['Aguardando Amazon','Pendente Seller'].includes(c.status)?'<div class="subsection sp34-case" id="sp34CaseDetails" data-case="'+safe(c.id)+'"><h3>Acompanhamento operacional</h3><p>Consultando informações…</p></div>':''}
 async function fillCase(cid){const node=$('sp34CaseDetails');if(!node||!active()||node.dataset.case!==cid)return;const id=getSession(),e=epoch;
  try{const {data:c,error}=await db.rpc('sp34_caso',{p_id:cid});if(!valid(id,e)||$('sp34CaseDetails')!==node)return;if(error)throw error;if(!c){node.textContent='Chamado encerrado.';return;}
   node.innerHTML='<h3>Acompanhamento operacional</h3><div class="detail-grid"><div class="detail-box"><small>Última tratativa registrada por</small><strong>'+safe(c.ultimo_analista||'Sem autoria registrada')+'</strong><small>'+safe(c.ultima_tratativa?when(c.ultima_tratativa):'Sem tratativa')+'</small></div><div class="detail-box"><small>Última comunicação / próxima cobrança</small><strong>'+safe(c.ultima_comunicacao?when(c.ultima_comunicacao):'Não registrada')+'</strong><small>'+safe(c.proxima_cobranca?date(c.proxima_cobranca)+' · '+c.base_cobranca:'Não aplicável')+'</small></div><div class="detail-box"><small>Última conferência</small><strong>'+safe(c.conferido_por||'Sem conferência')+'</strong><small>'+safe(c.conferido_em?when(c.conferido_em):'—')+'</small></div></div>'+btn(c.conferido_hoje?'Conferido hoje':c.dia_util?'Confirmar conferência':'Dia não útil','data-sp34-confirm',cid,!c.dia_util||c.conferido_hoje)+'<p id="sp34CaseFeedback" role="status" class="feedback"></p>';
  }catch(err){if(valid(id,e)&&$('sp34CaseDetails')===node)node.textContent='Falha ao consultar acompanhamento: '+err.message}
 }
 async function write(el,action,after,fb='sp34Feedback'){if(!active()||writeBusy)return;writeBusy=true;if(el)el.disabled=true;const id=getSession(),e=epoch;try{const q=await action();if(!valid(id,e))return;if(q.error)throw q.error;await after(q.data);}catch(err){if(valid(id,e)){feedback(fb,err.message,true);msg(err.message,true)}}finally{if(epoch===e){writeBusy=false;if(el?.isConnected)el.disabled=false}}}
 async function confirmCase(cid,el){await write(el,()=>db.rpc('sp34_confirmar',{p_id:cid}),async d=>{msg(d.registrado?'Conferência registrada.':'Já conferido pela equipe hoje.');if(visible())await Promise.all([load(),loadNotices()]);else await load(true);await fillCase(cid);},$('sp34CaseDetails')?'sp34CaseFeedback':'sp34Feedback')}
 function filterTo(f){if(!active())return false;if(f==='prod'){$('sp34ProdPanel').scrollIntoView({block:'start'});return true;}if(!['todos','conferidos','conferencia','cobranca','antigos','amazon','seller'].includes(f))return false;filter=f;search='';page=0;$('sp34Search').value='';$('sp34Filter').value=f;$('sp34QueuePanel').scrollIntoView({block:'start',behavior:'smooth'});$('sp34QueueTitle').focus({preventScroll:true});return load();}
 $('sp34Filters').onsubmit=e=>{e.preventDefault();filter=$('sp34Filter').value;search=$('sp34Search').value.trim();page=0;load()};
 $('sp34Prev').onclick=()=>{if(page>0){page--;load()}};$('sp34Next').onclick=()=>{if(last&&(page+1)*50<last.total){page++;load()}};
 $('sp34AlertPrev').onclick=()=>{if(alertPage>0){alertPage--;loadNotices()}};$('sp34AlertNext').onclick=()=>{if(notice&&(alertPage+1)*50<notice.total_novas){alertPage++;loadNotices()}};$('sp34ReadPrev').onclick=()=>{if(readPage>0){readPage--;loadNotices()}};$('sp34ReadNext').onclick=()=>{if(notice&&(readPage+1)*50<notice.total_lidas){readPage++;loadNotices()}};
 $('sp34Period').onchange=()=>{const v=$('sp34Period').value,d=last?.hoje||today();if(v==='custom')return;to=v==='ontem'?shift(d,-1):d;from=v==='7'?shift(d,-6):v==='30'?shift(d,-29):to;$('sp34From').value=from;$('sp34To').value=to;load()};
 $('sp34ProdFilters').onsubmit=e=>{e.preventDefault();const a=$('sp34From').value,b=$('sp34To').value;if(!a||!b||a>b||b>(last?.hoje||today())||new Date(b)-new Date(a)>366*86400000){feedback('sp34Feedback','Período inválido (máximo 367 dias, sem datas futuras).',true);return;}from=a;to=b;$('sp34Period').value='custom';load()};
 $('sp34Bell').onclick=()=>{if(active()){switchView('operacional');$('sp34AlertsPanel').scrollIntoView({block:'start'})}};
 $('sp34HolidayForm').onsubmit=e=>{e.preventDefault();const dia=$('sp34HolidayDate').value,descricao=$('sp34HolidayName').value.trim();if(!dia||!descricao)return;write(null,()=>db.from('sp34_feriados').insert({dia,descricao}),async()=>{e.target.reset();feedback('sp34HolidayFeedback','Data adicional cadastrada.');await holidays();await load()},'sp34HolidayFeedback')};
 document.addEventListener('click',async e=>{if(!active())return;
  const f=e.target.closest('[data-sp34-filter]');if(f){filterTo(f.dataset.sp34Filter);return}
  const o=e.target.closest('[data-sp34-open]');if(o){showCase(o.dataset.sp34Open);return}
  const c=e.target.closest('[data-sp34-confirm]');if(c){await confirmCase(c.dataset.sp34Confirm,c);return}
  const r=e.target.closest('[data-sp34-read]');if(r){await write(r,async()=>{const q=await db.from('sp34_leituras').insert({chave:r.dataset.sp34Read});return q.error?.code==='23505'?{error:null}:q},()=>loadNotices(),'sp34AlertFeedback');return}
  const h=e.target.closest('[data-sp34-holiday-delete]');if(h&&window.confirm('Remover esta data adicional do calendário?'))await write(h,()=>db.from('sp34_feriados').delete().eq('dia',h.dataset.sp34HolidayDelete),async()=>{await holidays();await load()},'sp34HolidayFeedback');
 });
 window.setInterval(()=>{if(active()&&!document.hidden&&!writeBusy){if(visible()){load();loadNotices()}else loadNotices(true)}},60000);
 return Object.freeze({clear,open,refresh:async()=>{const r=await Promise.all([load(),loadNotices()]);return r.every(Boolean)},badge:()=>loadNotices(true),caseMarkup,fillCase,filterTo});
}});
