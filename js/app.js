'use strict';
(() => {
const C = window.SELLERPRO_CONFIG;
const mode=document.querySelector('meta[name="sellerpro-environment"]')?.content;
const blocked=message=>{const notice=document.getElementById('authMessage');if(notice){notice.textContent=message;notice.classList.add('error')}document.querySelectorAll('#authShell input,#authShell button').forEach(el=>el.disabled=true);document.getElementById('appShell')?.classList.add('hidden');};
if(!window.SellerProEnvironment?.validate(C,window.location,mode)){blocked('Configuração de ambiente incompatível. Conexão bloqueada por segurança.');return;}
if(!window.supabase?.createClient){blocked('Biblioteca Supabase indisponível. Recarregue a página.');return;}
// Recuperação: sessão efêmera separada do login normal.
const recoveryQuery=new URLSearchParams(window.location.search),recoveryHash=new URLSearchParams(window.location.hash.slice(1));
if(recoveryQuery.get('recovery')==='1'||recoveryQuery.get('type')==='recovery'||recoveryHash.get('type')==='recovery'){
 recoveryQuery.set('recovery','1');window.history.replaceState(null,'',window.location.pathname+'?'+recoveryQuery.toString()+window.location.hash);
 (function installRecovery(w,doc,C){
 const $=id=>doc.getElementById(id),ids=['loginForm','forgotPasswordForm','changePasswordForm','recoveryPasswordForm','mfaChallengeForm'];
 const hide=()=>{for(const id of ids)$(id).classList.add('hidden');$('authShell').classList.remove('hidden');$('appShell').classList.add('hidden')};
 const notice=(msg,error=false)=>{const el=$('authMessage');el.textContent=msg;el.classList.toggle('error',error)};
 const auth=w.supabase.createClient(C.url,C.publishableKey,{auth:{storageKey:'sellerpro-recovery-isolated',persistSession:false,autoRefreshToken:false,detectSessionInUrl:true,flowType:'implicit'}}).auth,mfa=w.SellerProMfa.create(auth);
 let userId=null,stage='waiting',busy=false,finished=false;
 const back=doc.createElement('button');back.type='button';back.className='button-secondary';back.textContent='Voltar ao login';$('authShell').querySelector('.auth-card').append(back);
 const fail=()=>{stage='failed';hide();notice('Link inválido, expirado ou sessão de recuperação não confirmada. Volte ao login e solicite um novo link.',true)};
 hide();notice('Validando link de recuperação…');
 async function advance(){
  if(!userId||finished)return;
  try{
   const {data,error}=await auth.getUser();if(error||data?.user?.id!==userId)throw Error('invalid recovery session');
   const st=await mfa.state();if(finished)return;
   hide();$('mfaChallengeForm').reset();$('mfaFactor').replaceChildren();
   if(!st.allowed){
    if(!st.required||!st.factors.length)throw Error('factor unavailable');
    for(const factor of st.factors){const o=doc.createElement('option');o.value=factor.id;o.textContent=factor.name;$('mfaFactor').append(o)}
    stage='mfa';$('mfaChallengeForm').classList.remove('hidden');notice('Confirme o código do autenticador antes de redefinir a senha.');return;
   }
   stage='password';$('recoveryPasswordForm').classList.remove('hidden');notice('Link validado. Escolha e confirme uma nova senha.');
  }catch{fail()}
 }
 $('mfaChallengeForm').onsubmit=async e=>{e.preventDefault();if(stage!=='mfa'||busy||finished)return;busy=true;const b=e.target.querySelector('button.primary');b.disabled=true;try{await mfa.verify($('mfaFactor').value,$('mfaCode').value.trim());await advance()}catch{notice('Código inválido ou expirado. Tente novamente.',true)}finally{$('mfaCode').value='';busy=false;b.disabled=false}};
 $('recoveryPasswordForm').onsubmit=async e=>{e.preventDefault();if(stage!=='password'||busy||finished)return;const pw=$('recoveryNewPassword').value;if(pw.length<12||pw!==$('recoveryConfirmPassword').value)return notice('As senhas precisam coincidir e ter pelo menos 12 caracteres.',true);busy=true;const b=e.target.querySelector('button.primary');b.disabled=true;try{
  const {data,error}=await auth.getUser();if(error||data?.user?.id!==userId){fail();return}
  const st=await mfa.state();if(!st.allowed){await advance();return}
  const changed=await auth.updateUser({password:pw});if(changed.error)throw Error('update failed');
  finished=true;stage='finished';e.target.reset();hide();
  let ended=false;try{ended=!(await auth.signOut({scope:'local'})).error}catch{}
  notice(ended?'Senha atualizada. Volte ao login e entre com a nova senha.':'Senha atualizada, mas não foi possível encerrar esta sessão. Feche esta janela e abra o login em uma nova janela privativa.',!ended);
 }catch{notice('Não foi possível alterar a senha. Confira os requisitos ou solicite outro link.',true)}finally{busy=false;b.disabled=false}};
 back.onclick=async()=>{if(busy)return;finished=true;hide();try{await auth.signOut({scope:'local'})}catch{}w.location.replace(w.location.origin+w.location.pathname)};
 // A sessão inicial comum não autoriza recuperação.
 auth.onAuthStateChange((event,session)=>{
  if(event==='PASSWORD_RECOVERY'&&session?.user?.id&&!finished&&!userId){userId=session.user.id;stage='validating';w.setTimeout(()=>{void advance()},0)}
  if(event==='INITIAL_SESSION'&&!userId)w.setTimeout(()=>{if(!userId&&!finished)fail()},2000);
  if(event==='SIGNED_OUT'&&!finished){userId=null;fail()}
 });
 w.setTimeout(()=>{if(!userId&&!finished)fail()},8000);
})(window,document,C);return;
}
const db = window.supabase.createClient(C.url,C.publishableKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
const $ = id=>document.getElementById(id);
const mfa=window.SellerProMfa.create(db.auth);
const esc=s=>String(s??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const date=s=>s?new Date(s).toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'}):'—';
const when=s=>s?new Date(s).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}):'—';
const statusClass=s=>s==='Aguardando Amazon'?'amazon':s==='Pendente Seller'?'seller':s==='Desistência'?'desistencia':'final';
const statusLabel=s=>s==='Finalizado'?'Resolvido':s||'—';
const statusBadge=s=>`<span class="status ${statusClass(s)}">${esc(statusLabel(s))}</span>`;
const isAdmin=()=>me?.cargo==='admin';
const closedStatus=s=>['Finalizado','Resolvido','Concluido','Desistência'].includes(s);
const statusValues=['Aguardando Amazon','Pendente Seller','Finalizado','Desistência'];
let activeMetric=null,formsPage=0,formsError='',statusSaving=false,meetingSaving=false,peopleAll=false,peoplePage=0,dashboardPage=0;
const publicRef=c=>'Ticket interno '+String(c.id).replace(/-/g,'').slice(0,12).toUpperCase();
function statusControl(c){return !isAdmin()?statusBadge(c.status):`<details class="quick-status"><summary aria-label="Alterar status de ${esc(publicRef(c))}">${statusBadge(c.status)}<span aria-hidden="true"> ▾</span></summary><div class="quick-status-menu">${statusValues.map(x=>`<button type="button" data-quick-case="${esc(c.id)}" data-quick-status="${esc(x)}" ${c.status===x?'aria-current="true"':''}>${statusBadge(x)}</button>`).join('')}</div></details>`}
async function changeQuickStatus(id,status){if(!isAdmin()||statusSaving||!statusValues.includes(status))return;const c=choose(cases,id);if(!c||c.status===status){document.querySelectorAll('.quick-status[open]').forEach(x=>x.open=false);return}statusSaving=true;const metric=activeMetric;try{const now=new Date().toISOString();const {data,error}=await db.from('chamados').update({status,atualizado_em:now,finalizado_em:closedStatus(status)?(closedStatus(c.status)?c.finalizado_em||now:now):null}).eq('id',id).select('id,status,atualizado_em,finalizado_em').single();if(error)throw error;Object.assign(c,data);sortCases();render();refreshDay();if(metric)showMetric(metric);else if($('modalLayer').classList.contains('drawer'))showCase(id);msg('Status atualizado: '+statusLabel(status));}catch(e){msg('Falha ao atualizar status: '+e.message,true);if(metric)modalAlert('Falha ao atualizar status: '+e.message,true);}finally{statusSaving=false;document.querySelectorAll('.quick-status[open]').forEach(x=>x.open=false)}}
const choose=(rows,id)=>rows.find(x=>x.id===id);
let me=null, people=[],stores=[],cases=[],tickets=[],treatments=[],attachments=[],categories=[],formEntries=[],employees=[],selectedCase=null,ready=false,recoveryMode=false,formsSource="novo";
let hasResumo=true;
const msg=(t,error=false)=>{const el=$('globalMessage');el.textContent=t||'';el.classList.toggle('error',!!error);if(ready&&me)notify(t,error)};
const authMsg=(t,error=true)=>{const el=$('authMessage');el.textContent=t||'';el.classList.toggle('error',error)};
const opts=(arr,selected='',label='Selecionar...')=>`<option value="">${esc(label)}</option>`+arr.map(x=>`<option value="${esc(x.value)}" ${x.value===selected?'selected':''}>${esc(x.label)}</option>`).join('');
const safeUrl=u=>{try{const x=new URL(u);return x.protocol==='https:'?x.href:null}catch{return null}};
const zendeskUrl=ticketId=>ticketId?`https://amazonlatam.zendesk.com/hc/pt-br/requests/${String(ticketId).replace(/[^0-9]/g,'')}`:null;
const ticketUrl=t=>safeUrl(t?.url_ticket)||safeUrl(zendeskUrl(t?.ticket_id));
const ticketLink=t=>{const url=ticketUrl(t), label='#'+esc(t.ticket_id); return url?`<a class="ticket-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`:`<span class="ticket-link muted">${label}</span>`};
const titleFor=x=>x.resumo||x.descricao_original||x.titulo||'Sem resumo';
const ticketFor=c=>byTicket.get(c.id)||[];
const centralIdsFor=c=>String(c?.ids_chamados_seller_central||'').split(/[\s,;\/]+/).map(s=>s.trim()).filter(Boolean);
function normalizeCentralIds(raw){
  const text=String(raw||'').trim();if(!text)return null;
  if(text.length>2000)throw Error('A lista de chamados Seller Central deve ter no máximo 2000 caracteres.');
  const items=text.split(/[,;\/\s]+/).map(s=>s.trim().replace(/^#/,'')).filter(Boolean);
  if(items.some(s=>!/^[0-9]{3,20}$/.test(s)))throw Error('Use somente números de chamados Seller Central, separados por /, vírgula ou espaço.');
  const ids=unique(items);if(ids.length>40)throw Error('Informe no máximo 40 IDs de chamados Seller Central.');
  return ids.join(' / ');
}
const storeFor=c=>byStore.get(c.loja_id)||firstStore.get(c.seller_id)||null;
const personFor=c=>byPerson.get(storeFor(c)?.seller_id||c.seller_id);
const meeting=c=>!!c.importante_reuniao;
const refreshed=c=>c.atualizado_em||c.criado_em;
const brDay=s=>{const d=new Date(s);if(!s||!Number.isFinite(d.getTime()))return '';const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(d);const get=t=>parts.find(p=>p.type===t)?.value;return `${get('year')}-${get('month')}-${get('day')}`};
// Datas civis em Brasília, sem depender do fuso local do navegador.
let appliedPeriod={kind:'all',from:'',to:''};
const dayShift=(day,amount)=>{const d=new Date(day+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+amount);return d.toISOString().slice(0,10)};
function periodBounds(kind,today){
  const monthStart=today.slice(0,7)+'-01';
  switch(kind){
    case 'today':return {from:today,to:today};
    case 'yesterday':{const d=dayShift(today,-1);return {from:d,to:d}}
    case 'last7':return {from:dayShift(today,-6),to:today};
    case 'last30':return {from:dayShift(today,-29),to:today};
    case 'thisMonth':return {from:monthStart,to:today};
    case 'lastMonth':{const last=dayShift(monthStart,-1);return {from:last.slice(0,7)+'-01',to:last}}
    default:return {from:'',to:''};
  }
}
function activeBounds(){return appliedPeriod.kind==='custom'?appliedPeriod:periodBounds(appliedPeriod.kind,brDay(new Date().toISOString()))}
function periodCases(rows=cases){const {from,to}=activeBounds();if(!from&&!to)return rows;return rows.filter(c=>{const d=brDay(c.criado_em);return !!d&&(!from||d>=from)&&(!to||d<=to)})}
function periodLabel(){const {from,to}=activeBounds(),fmt=x=>x.split('-').reverse().join('/');return !from&&!to?'Todo o período':from===to?fmt(from):`${fmt(from)} a ${fmt(to)}`}
function syncCustomDates(){const f=$('dashFrom'),t=$('dashTo');f.max=t.value||'';t.min=f.value||'';t.setCustomValidity(f.value&&t.value&&f.value>t.value?'A data final deve ser igual ou posterior à inicial.':'')}
function meetingControl(c){return !isAdmin()?'':`<label class="meeting-check" title="${meeting(c)?'Retirar da reunião':'Incluir na reunião'}"><input type="checkbox" aria-label="Reunião: ${esc(publicRef(c))}" data-meeting-toggle="${esc(c.id)}" ${meeting(c)?'checked':''} ${meetingSaving?'disabled':''}><span class="meeting-indicator" aria-hidden="true"></span></label>`}
async function changeMeeting(id,value){if(!isAdmin()||meetingSaving)return;const c=choose(cases,id);if(!c)return;const metric=activeMetric;let failure='';meetingSaving=true;document.querySelectorAll('[data-meeting-toggle]').forEach(el=>el.disabled=true);try{const {data,error}=await db.from('chamados').update({importante_reuniao:value,atualizado_em:new Date().toISOString()}).eq('id',id).select('id,importante_reuniao,atualizado_em').single();if(error)throw error;Object.assign(c,data);sortCases();msg(value?'Ticket incluído na pauta de reunião.':'Ticket retirado da pauta de reunião.')}catch(e){failure='Falha ao atualizar reunião: '+e.message;msg(failure,true)}finally{meetingSaving=false;render();refreshDay();if($('modalLayer').classList.contains('drawer'))showCase(id);if(metric&&activeMetric===metric){showMetric(metric);if(failure)modalAlert(failure,true)}}}
function desistCount(rows){const ids=rows.filter(c=>c.status==='Desistência').map(c=>c.seller_id||storeFor(c)?.seller_id).filter(Boolean);return new Set(ids).size}

function sortCases(){cases.sort((a,b)=>new Date(refreshed(b)||0)-new Date(refreshed(a)||0))}
function unique(arr){return [...new Set(arr)]}
function getToken(){return db.auth.getSession().then(({data,error})=>{if(error||!data.session?.access_token)throw Error('Sessão expirada. Entre novamente.');return data.session.access_token})}
async function activeProfile(){const {data:{user},error}=await db.auth.getUser();if(error||!user)throw Error('Faça login novamente.');const r=await db.from('usuarios').select('id,nome,email,cargo,ativo,precisa_trocar_senha').eq('id',user.id).single();if(r.error||!r.data||!r.data.ativo||!['admin','usuario'].includes(r.data.cargo))throw Error('Sua conta não está autorizada.');return r.data}
async function start(){if(recoveryMode)return;if(!db){authMsg('Biblioteca Supabase não carregada. Verifique sua conexão.');return}try{me=await activeProfile();if(recoveryMode||!await mfaAccess()||recoveryMode)return;if(me.precisa_trocar_senha){$('loginForm').classList.add('hidden');$('changePasswordForm').classList.remove('hidden');$('forgotPasswordForm').classList.add('hidden');$('recoveryPasswordForm').classList.add('hidden');$('authShell').classList.remove('hidden');$('appShell').classList.add('hidden');return}authenticated();await reload();if(isAdmin())operacional.badge()}catch(e){me=null;$('authShell').classList.remove('hidden');$('appShell').classList.add('hidden');authMsg(e.message)}}
function authenticated(){$('authShell').classList.add('hidden');$('appShell').classList.remove('hidden');$('accountName').textContent=me.nome;$('accountEmail').textContent=me.email;$('accountRole').textContent=me.cargo==='admin'?'Administrador':'Usuário';$('avatar').textContent=(me.nome||'?').trim().slice(0,1).toLocaleUpperCase('pt-BR');$('miniName').textContent=me.nome;$('miniRole').textContent=me.cargo==='admin'?'Administrador':'Usuário';$('adminNav').classList.toggle('hidden',!isAdmin());$('dayPanel').classList.toggle('hidden',!isAdmin());$('findAll').classList.toggle('hidden',!isAdmin());if(!isAdmin()){operacional.clear();automacoes.clear();relatorios.clear();reunioes.clear();}document.querySelectorAll('#navigation .nav').forEach(n=>n.classList.toggle('hidden',!isAdmin()&&n.dataset.view!=='dashboard'));$('sp35Administracao').classList.toggle('hidden',!isAdmin());setNavFolder('sp35Conferencia',true);setNavFolder('sp35Administracao',false);$('newCaseTop').classList.toggle('hidden',!isAdmin());$('dashboardSearch').placeholder=isAdmin()?'Buscar por MCID, ticket ou resumo':'Buscar por referência do ticket';$('dashboardHead').innerHTML=isAdmin()?'<tr><th>MCID / Loja</th><th>Ticket</th><th>Status</th><th>Criado em</th><th>Última atualização</th><th>Resumo</th><th>Ações</th><th>Reunião</th></tr>':'<tr><th>Referência interna</th><th>Status</th><th>Aberto em</th><th>Última atualização</th></tr>';switchView('dashboard')}
async function fetchAll(table,cols='*',sort='criado_em',caseId=null){let arr=[];for(let offset=0;;offset+=500){let q=db.from(table).select(cols).range(offset,offset+499);if(caseId)q=q.eq('chamado_id',caseId);if(sort)q=q.order(sort,{ascending:false});q=q.order('id',{ascending:true});const {data,error}=await q;if(error)throw Error(`${table}: ${error.message}`);arr.push(...data);if(data.length<500)return arr}}
async function reload(){if(recoveryMode)return false;try{msg('Carregando informações do Supabase de '+C.environment+'...');let profile;try{profile=await activeProfile()}catch(err){purgePrivateData();closeModal();me=null;ready=false;showLoginScreen(err.message);return false}if(!await mfaAccess())return false;if(profile.precisa_trocar_senha){purgePrivateData();closeModal();ready=false;me=profile;await start();return false}if(profile.cargo!==me?.cargo){me=profile;closeModal();authenticated()}else me=profile;if(!isAdmin()){purgePrivateData();const rows=[];for(let offset=0;;offset+=500){const {data,error}=await db.rpc('dashboard_status_leitura').range(offset,offset+499);if(error)throw error;rows.push(...(data||[]));if(!data||data.length<500)break}cases=rows;sortCases();ready=true;render();msg(`${cases.length} ticket(s) · Consulta de status somente leitura.`);return true}const [p,s,c,t,tr,a,cat]=await Promise.all([fetchAll('sellers'),fetchAll('lojas_amazon'),fetchAll('chamados'),fetchAll('tickets_zendesk'),fetchAll('tratativas'),fetchAll('anexos_chamados'),fetchAll('categorias_amazon','*',null)]);people=p;stores=s;cases=c;tickets=t;treatments=tr;attachments=a;categories=cat;sortCases();ready=true;render();const formsOK=await loadFormEntries();refreshDay();if(!formsOK){msg('Dados principais atualizados, mas a fila não pôde ser consultada.',true);return false}msg(`${cases.length} tickets, ${stores.length} lojas e ${people.length} pessoas no ambiente de ${C.environment}.`);return true}catch(e){purgePrivateData();closeModal();ready=false;render();msg('Falha ao consultar o banco: '+e.message,true);return false}}
function purgePrivateData(){resetUX();reunioes?.clear();relatorios?.clear();automacoes?.clear();operacional?.clear();healthPanel?.clear();auditEpoch++;if($('auditTable'))$('auditTable').innerHTML='';cases=[];people=[];stores=[];cases=[];tickets=[];treatments=[];attachments=[];categories=[];formEntries=[];employees=[];indexData();document.querySelectorAll('#dashboardTable,#casesTable,#peopleList,#historyList,#formsTable,#meetingTable,#employeesTable,#meetingSearchResults,#storePersonResults').forEach(n=>n.innerHTML='')}
function render(){indexData();renderMetrics();renderCaseTable('dashboardTable','dashboardSearch','dashboardStatus');if(!isAdmin())return;renderSection(currentView()?.id?.slice(5));}
function renderMetrics(){const rows=periodCases(),count=s=>rows.filter(c=>c.status===s).length;const a=count('Aguardando Amazon'),b=count('Pendente Seller'),d=count('Desistência');$('metricTotal').textContent=rows.length;$('metricAmazon').textContent=a;$('metricSeller').textContent=b;$('metricOpen').textContent=a+b;$('metricFinal').textContent=rows.filter(c=>closedStatus(c.status)).length;$('dashPeriodNote').textContent=periodLabel()+' · '+rows.length+' ticket(s)';$('metricResolved').textContent=rows.filter(c=>closedStatus(c.status)&&c.status!=='Desistência').length;$('metricWithdrawn').textContent=d}
function filteredCases(q,status){
 const key=normalize(q);
 return cases.filter(c=>(!status||c.status===status)&&(!key||(isAdmin()?searchText(c):normalize(publicRef(c))).includes(key)))
}
function renderCaseTable(tableId,searchId,statusId){let q=$(searchId).value.trim().toLocaleLowerCase('pt-BR');let stat=$(statusId).value;const dash=tableId==='dashboardTable';let list=filteredCases(q,stat);if(dash){list=periodCases(list);const pages=Math.max(1,Math.ceil(list.length/50));dashboardPage=Math.max(0,Math.min(dashboardPage,pages-1));$('dashboardCount').textContent=`${list.length} ticket(s) encontrado(s)${stat==='Desistência'&&isAdmin()?` · ${desistCount(list)} pessoa(s) distinta(s) com ticket em desistência`:''}`;$('dashboardPageLabel').textContent=`Página ${dashboardPage+1} de ${pages}`;$('dashboardPrev').disabled=dashboardPage===0;$('dashboardNext').disabled=dashboardPage>=pages-1;list=list.slice(dashboardPage*50,dashboardPage*50+50)}else list=paginate('casesTable',list,q+'|'+stat);if(!isAdmin()){if(!dash)return;$(tableId).innerHTML=list.length?list.map(readonlyRow).join(''):'<tr><td colspan="4">Nenhum chamado encontrado.</td></tr>';return}$(tableId).innerHTML=list.length?list.map(c=>{const st=storeFor(c);const tt=ticketFor(c);return `<tr><td><button class="link-button" data-open-store="${esc(st?.id||'')}">${esc(st?.mcid||'XXX · Sem MCID')}</button><small class="metric-secondary">${esc(st?.nome_loja||'')}</small><small class="metric-secondary">${esc(publicRef(c))}</small></td><td>${tt.length?tt.map(ticketLink).join(', '):'<span class="muted">Pendente</span>'}</td><td>${dash?statusControl(c):statusBadge(c.status)}</td><td class="metric-date">${when(c.criado_em)}</td>${dash?`<td class="metric-date">${when(refreshed(c))}</td>`:''}<td><div class="summary" title="${esc(titleFor(c))}">${esc(titleFor(c))}</div></td><td><button class="button-secondary" data-open-case="${esc(c.id)}">Detalhes</button></td>${dash?`<td class="meeting-cell">${meetingControl(c)}</td>`:''}</tr>`}).join(''):`<tr><td colspan="${dash?8:6}">Nenhum chamado encontrado.</td></tr>`}
function renderPeople(){if(!isAdmin())return;const q=$('peopleSearch').value.trim().replace(/#(?=\d)/g,''),hint=$('peopleSearchHint'),pager=$('peoplePager'),search=window.SellerProCategorySearch.matches;if(q.length<2&&!peopleAll){$('peopleList').innerHTML='';hint.textContent='Digite pelo menos 2 caracteres ou clique em Mostrar todas as pessoas e lojas.';pager.classList.add('hidden');return}
 const storeMap=new Map(),caseMap=new Map(),ticketMap=new Map(),personCaseMap=new Map();for(const s of stores){const rows=storeMap.get(s.seller_id)||[];rows.push(s);storeMap.set(s.seller_id,rows)}for(const t of tickets){const rows=ticketMap.get(t.chamado_id)||[];rows.push(t);ticketMap.set(t.chamado_id,rows)}for(const c of cases){const rows=caseMap.get(c.loja_id)||[];rows.push(c);caseMap.set(c.loja_id,rows);const p=personCaseMap.get(c.seller_id)||[];p.push(c);personCaseMap.set(c.seller_id,p)}
 const forStore=s=>(caseMap.get(s.id)||[]).flatMap(c=>ticketMap.get(c.id)||[]),storeHay=s=>[s.mcid,s.nome_loja,s.cnpj,s.email_conta,...forStore(s).map(t=>t.ticket_id)].filter(Boolean).join(' '),personHay=p=>[p.nome,p.email,p.telefone,...(storeMap.get(p.id)||[]).map(storeHay),...(personCaseMap.get(p.id)||[]).flatMap(c=>(ticketMap.get(c.id)||[]).map(t=>t.ticket_id))].filter(Boolean).join(' ');
 const list=people.filter(p=>!q||search(personHay(p),q)).sort((a,b)=>String(a.nome).localeCompare(String(b.nome),'pt-BR')),personIds=new Set(people.map(p=>p.id)),orphans=stores.filter(s=>!personIds.has(s.seller_id)&&(!q||search(storeHay(s),q))),groups=[...list.map(p=>({p,ss:storeMap.get(p.id)||[]})),...orphans.map(s=>({p:null,ss:[s]}))],pages=Math.max(1,Math.ceil(groups.length/30));peoplePage=Math.max(0,Math.min(peoplePage,pages-1));hint.textContent=`${list.length} pessoa(s) · ${groups.reduce((n,g)=>n+g.ss.length,0)} loja(s)`;pager.classList.toggle('hidden',!groups.length);$('peoplePageLabel').textContent=`Página ${peoplePage+1} de ${pages}`;$('peoplePrev').disabled=peoplePage===0;$('peopleNext').disabled=peoplePage>=pages-1;
 const rows=groups.slice(peoplePage*30,peoplePage*30+30).flatMap(({p,ss})=>{const name=p?.nome||'Sem pessoa vinculada',span=Math.max(1,ss.length),first=`<td rowspan="${span}" class="sp37-person-name"><strong>${esc(name)}</strong><small>${esc(p?.telefone||'Sem telefone')}</small></td><td rowspan="${span}">${esc(p?.email||'—')}</td><td rowspan="${span}" class="sp37-person-action">${p?`<button type="button" class="button-secondary" data-open-person="${esc(p.id)}">Ver pessoa</button>`:'—'}</td>`;return (ss.length?ss:[null]).map((s,i)=>{const ts=s?forStore(s):(p?(personCaseMap.get(p.id)||[]).filter(c=>!c.loja_id).flatMap(c=>ticketMap.get(c.id)||[]):[]);const links=[...new Map(ts.map(t=>[String(t.ticket_id),t])).values()].map(ticketLink).join(' · ');return `<tr class="${i===0?'sp37-person-start':''}">${i===0?first:''}<td>${s?`<button type="button" class="link-button" data-open-store="${esc(s.id)}">${esc(s.mcid||'XXX · Sem MCID')}</button>`:'Sem loja'}</td><td class="sp37-ticket-links">${links||'<span class="muted">Sem ticket Zendesk</span>'}</td><td>${esc(s?.situacao_conta||'—')}</td><td>${s?`<button class="button-secondary" type="button" data-open-store="${esc(s.id)}">Ver loja</button>`:'—'}</td></tr>`})}).join('');
 $('peopleList').innerHTML=rows?`<div class="table-scroller"><table class="sp37-people-table"><thead><tr><th>Pessoa / telefone</th><th>E-mail</th><th>Ficha da pessoa</th><th>MCID</th><th>Ticket(s) Zendesk</th><th>Situação da conta</th><th>Ficha da loja</th></tr></thead><tbody>${rows}</tbody></table></div>`:'<p>Nenhuma pessoa ou loja encontrada com esses dados.</p>'}

function personSearchResults(){const q=$('storePersonSearch').value.trim().toLocaleLowerCase('pt-BR');const found=$('storePersonResults');$('storePerson').value='';$('storePersonSelected').textContent='Nenhuma pessoa selecionada.';if(q.length<2){found.classList.add('hidden');found.innerHTML='';return}const matches=people.filter(p=>`${p.nome} ${p.email||''} ${p.telefone||''}`.toLocaleLowerCase('pt-BR').includes(q)).slice(0,12);found.innerHTML=matches.length?matches.map(p=>`<button type="button" class="search-result" data-select-person="${esc(p.id)}"><strong>${esc(p.nome)}</strong><small>${esc(p.email||'Sem e-mail')}</small></button>`).join(''):'<p class="muted">Nenhuma pessoa encontrada.</p>';found.classList.remove('hidden')}
function renderHistory(){if(!isAdmin())return;const q=$('historySearch').value.trim().toLowerCase();const filter=$('historyStatus').value;const rows=filteredCases(q,filter).map(c=>({c,ts:byHistory.get(c.id)||[]}));$('historyCount').textContent=`${rows.length} ticket(s) · ${rows.reduce((n,x)=>n+x.ts.length,0)} tratativa(s)`;$('historyList').innerHTML=paginate('historyList',rows,q+'|'+filter).map(({c,ts})=>{const st=storeFor(c),p=personFor(c),last=ts[0],ticket=ticketFor(c);return `<tr><td><strong class="history-clamp" title="${esc(c.titulo)}">${esc(c.titulo)}</strong><small class="metric-secondary history-clamp">${esc(p?.nome||'Pessoa não vinculada')} · ${esc(st?.mcid||'XXX · Sem MCID')}</small></td><td><div class="history-ticket-clamp">${ticket.map(ticketLink).join(', ')||'Sem ticket'}</div></td><td>${statusBadge(c.status)}</td><td>${ts.length}</td><td>${last?`<strong>${esc(last.autor_tipo)}</strong> · ${when(last.criado_em)}<small class="metric-secondary history-preview">${esc(last.mensagem||'')}</small>`:'Nenhuma tratativa'}</td><td><button class="button-secondary" data-treatment-case="${esc(c.id)}">Ver tratativas</button></td></tr>`}).join('')||'<tr><td colspan="6">Nenhum ticket encontrado.</td></tr>'}
function showTreatments(id){if(!isAdmin())return;const c=choose(cases,id);if(!c)return;const st=storeFor(c),p=personFor(c),ts=treatments.filter(t=>t.chamado_id===id).sort((a,b)=>new Date(b.criado_em)-new Date(a.criado_em));modal('Tratativas do ticket',`${p?.nome||'Pessoa não vinculada'} · ${st?.mcid||'XXX · Sem MCID'}`,`<div class="history-toolbar"><div><h3>${esc(c.titulo)}</h3>${statusBadge(c.status)} · ${ts.length} registro(s)</div><button class="primary" id="historyAdd">+ Registrar tratativa</button><button class="button-secondary" data-open-case="${esc(id)}">Ficha do ticket</button></div><div class="treatment-timeline">${ts.map(t=>{const ticket=choose(tickets,t.ticket_zendesk_id);return `<article class="treatment-item"><header><strong>${esc(t.autor_tipo)}</strong><small>${when(t.criado_em)} · ${ticket?ticketLink(ticket):'Sem ticket'}</small></header><div class="treatment-message" tabindex="0" aria-label="Mensagem completa da tratativa">${esc(t.mensagem||'')}</div>${attachments.filter(a=>a.tratativa_id===t.id).map(fileLink).join('')}</article>`}).join('')||'<p class="muted">Nenhuma tratativa registrada neste ticket.</p>'}</div>`);$('historyAdd').onclick=()=>addTreatment(id,true)}
function readonlyRow(c){return `<tr><td>${esc(publicRef(c))}</td><td>${statusBadge(c.status)}</td><td>${when(c.criado_em)}</td><td>${when(refreshed(c))}</td></tr>`}
function metricCaseListRow(c){const st=storeFor(c),person=personFor(c),tt=ticketFor(c);const summary=titleFor(c);return `<tr><td><strong>${esc(st?.mcid||'XXX · Sem MCID')}</strong><small class="metric-secondary">${esc(st?.nome_loja||person?.nome||'Loja não informada')}</small><small class="metric-secondary">${esc(publicRef(c))}</small></td><td class="metric-list-ticket">${tt.length?tt.map(ticketLink).join(', '):'<span class="muted">Pendente</span>'}</td><td>${statusControl(c)}</td><td><span class="metric-list-summary" title="${esc(summary)}">${esc(summary)}</span></td><td class="metric-date">${when(c.criado_em)}</td><td class="metric-date">${when(refreshed(c))}</td><td><button class="button-secondary metric-details-btn" data-open-case="${esc(c.id)}">Detalhes</button></td><td class="meeting-cell">${meetingControl(c)}</td></tr>`}
function listRows(items){return items.map(c=>{const st=storeFor(c), ids=ticketFor(c).length?ticketFor(c).map(ticketLink).join(', '):'Ainda sem ticket';return `<tr><td>${esc(st?.mcid||'XXX · Sem MCID')}</td><td>${ids}</td><td>${statusBadge(c.status)}</td><td><div class="summary">${esc(titleFor(c))}</div></td><td><button class="button-secondary" data-open-case="${esc(c.id)}">Abrir</button></td></tr>`}).join('')||'<tr><td colspan="5">Nenhum ticket encontrado.</td></tr>'}
function renderMeetings(){if(isAdmin()&&currentView()?.id==='view-reunioes')reunioes.refreshPauta()}
function searchMeetingCases(){const q=$('meetingMcidSearch').value.trim().toLocaleLowerCase('pt-BR');const box=$('meetingSearchResults');if(!q){$('meetingFeedback').textContent='Informe o MCID da loja.';box.classList.add('hidden');return}const matches=cases.filter(c=>storeFor(c)?.mcid?.toLocaleLowerCase('pt-BR')===q);$('meetingFeedback').textContent=matches.length?`${matches.length} ticket(s) encontrado(s). Selecione os que devem entrar na reunião.`:'Nenhum ticket encontrado para esse MCID.';box.innerHTML=matches.map(c=>`<div class="meeting-match"><div><strong>${esc(c.titulo)}</strong><p>${statusBadge(c.status)} · ${esc(titleFor(c))}</p><small>${ticketFor(c).map(ticketLink).join(', ')||'Ainda sem ticket'}</small></div><button class="button-secondary" data-meeting-case="${esc(c.id)}" ${meeting(c)?'disabled':''}>${meeting(c)?'Já incluído':'Adicionar à reunião'}</button></div>`).join('');box.classList.toggle('hidden',!matches.length)}
async function addMeetingCase(id){const c=choose(cases,id);if(!c)return;try{const {error}=await db.from('chamados').update({importante_reuniao:true}).eq('id',id);if(error)throw error;await reload();searchMeetingCases();$('meetingFeedback').textContent='Ticket incluído na pauta de reunião.'}catch(err){$('meetingFeedback').textContent='Falha: '+err.message}}
function exportMeetingTickets(){const ids=[...new Set(cases.filter(meeting).flatMap(c=>ticketFor(c).map(t=>String(t.ticket_id).trim())).filter(Boolean))];if(!ids.length){$('meetingFeedback').textContent='Nenhum ticket vinculado aos tickets marcados para reunião.';return}const blob=new Blob([ids.join('\n')+'\n'],{type:'text/plain;charset=utf-8'}),url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download='tickets-reuniao-amazon.txt';document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);$('meetingFeedback').textContent=`Arquivo TXT com ${ids.length} ticket(s) gerado.`} 
function showMetric(which){const periodTitle=which==='todayDone'?'Encerrados hoje':periodLabel();activeMetric=which;const rules={total:()=>true,open:c=>['Aguardando Amazon','Pendente Seller'].includes(c.status),amazon:c=>c.status==='Aguardando Amazon',seller:c=>c.status==='Pendente Seller',final:c=>closedStatus(c.status)};const names={total:'Total de chamados',open:'Em andamento',amazon:'Aguardando Amazon',seller:'Pendente Seller',final:'Encerrados'};const subtitles={total:'Todos os tickets cadastrados no sistema',open:'Tickets em andamento que ainda exigem ação',amazon:'Tickets aguardando devolutiva da Amazon',seller:'Tickets dependentes de retorno do seller',final:'Tickets resolvidos ou por desistência'};if(which==='todayDone'){names.todayDone='Resolvidos hoje';subtitles.todayDone='Por data de encerramento em Brasília'}const items=which==='todayDone'?resolvedToday():periodCases().filter(rules[which]||rules.total);if(!isAdmin()){modal(names[which]||'Tickets',`${items.length} registro(s) · ${periodTitle} · Somente leitura`,`<div class="metric-list-scroll"><table><thead><tr><th>Referência interna</th><th>Status</th><th>Aberto em</th><th>Última atualização</th></tr></thead><tbody>${items.map(readonlyRow).join('')||'<tr><td colspan="4">Nenhum ticket encontrado.</td></tr>'}</tbody></table></div>`);activeMetric=which;return}modal(names[which]||'Tickets',`${items.length} registro(s) · ${periodTitle}`,`<div class="metric-modal-head"><span class="tag">${items.length} ticket(s)</span><p>${esc(subtitles[which]||'')}${which==='final'?` · ${items.filter(c=>c.status==='Desistência').length} ticket(s) por desistência · ${desistCount(items)} pessoa(s) distinta(s)`:''}</p></div><div class="metric-list-scroll" role="region" aria-label="Lista de chamados" tabindex="0"><table class="metric-list-table"><thead><tr><th>MCID / Loja</th><th>Ticket</th><th>Status</th><th>Resumo</th><th>Criado em</th><th>Última atualização</th><th>Ação</th><th class="meeting-cell">Reunião</th></tr></thead><tbody>${items.length?items.map(metricCaseListRow).join(''):'<tr><td colspan="8" class="metric-empty">Nenhum chamado encontrado.</td></tr>'}</tbody></table></div><div id="modalFeedback" class="feedback"></div>`);activeMetric=which}
const formSource=x=>x.origem_tipo||'novo';
async function loadFormEntries(){if(!isAdmin())return false;const sessionId=me.id;formsError='';let items=[];try{for(let offset=0;;offset+=500){const {data,error}=await db.from('entradas_forms').select('*').order('recebido_em',{ascending:false}).order('id',{ascending:true}).range(offset,offset+499);if(error)throw error;items.push(...(data||[]));if(!data||data.length<500)break}if(!isAdmin()||me.id!==sessionId)return false;const personIds=new Set(people.map(p=>p.id)),storeIds=new Set(stores.map(s=>s.id));if(items.some(x=>(x.seller_id&&!personIds.has(x.seller_id))||(x.loja_id&&!storeIds.has(x.loja_id)))){const [p,s]=await Promise.all([fetchAll('sellers'),fetchAll('lojas_amazon')]);if(!isAdmin()||me.id!==sessionId)return false;people=p;stores=s;indexData();renderPeople()}}catch(error){if(!isAdmin()||me.id!==sessionId)return false;formEntries=[];formsError='Fila indisponível: '+error.message;renderFormEntries();return false}formEntries=items;renderFormEntries();formCount();return true}
function setFormsSource(source){formsPage=0;formsSource=source==='historico'?'historico':'novo';$('formsSearch').value='';$('formsStatus').value='pendente';$('formsStatus').classList.toggle('hidden',formsSource==='historico');document.querySelectorAll('[data-form-source]').forEach(btn=>{let active=btn.dataset.formSource===formsSource;btn.classList.toggle('active',active);btn.setAttribute('aria-selected',String(active))});$('formsSourceLink').classList.add('hidden');$('formsSourceLink').removeAttribute('href');renderFormEntries()}
function renderFormEntries(){const tb=$('formsTable');if(!tb)return;if(!isAdmin())return;if(formsError){$('formsFeedback').textContent=formsError;tb.innerHTML='<tr><td colspan="5">Não foi possível carregar os formulários.</td></tr>';return}const source=formsSource;const all=formEntries.filter(x=>formSource(x)===source);const query=$('formsSearch').value.trim().toLocaleLowerCase('pt-BR');const status=source==='novo'?$('formsStatus').value:'';const items=all.filter(x=>(!status||x.status===status)&&(!query||`${x.mcid||''} ${x.nome||''} ${x.resumo||''} ${source==='historico'?JSON.stringify(x.respostas||{}):''}`.toLocaleLowerCase('pt-BR').includes(query))).sort((a,b)=>new Date((b.resposta_em||b.recebido_em)||0)-new Date((a.resposta_em||a.recebido_em)||0));const pending=all.filter(x=>x.status==='pendente').length,auto=all.filter(x=>x.cadastro_status==='automatico').length,review=all.filter(x=>x.cadastro_status==='revisao'&&x.status==='pendente'&&(!x.seller_id||!x.loja_id)).length;$('formsFeedback').textContent=source==='novo'?`${pending} formulário(s) aguardando ticket · ${auto} cadastro(s) automático(s) · ${review} exigindo revisão · ${all.length} resposta(s).`:`${all.length} resposta(s) do histórico antigo — apenas consulta, não entra na fila de novos.`;$('formsSourceHint').textContent=source==='historico'?'Pesquise por MCID, nome ou resumo para consultar o histórico. Os registros não serão tratados como novas solicitações.':'O Supabase tenta identificar/cadastrar pessoa e loja automaticamente ao receber a resposta. Confira apenas os tickets com revisão necessária e depois crie/vincule o ticket.';const total=items.length;formsPage=Math.min(formsPage,Math.max(0,Math.ceil(total/50)-1));$('formsPager').classList.toggle('hidden',!total);$('formsPageLabel').textContent=`${total?formsPage*50+1:0}–${Math.min(total,(formsPage+1)*50)} de ${total}`;$('formsPrev').disabled=formsPage===0;$('formsNext').disabled=(formsPage+1)*50>=total;if(source==='historico'&&!all.length){$('formsSourceHint').textContent='Nenhum histórico importado. Abra a planilha antiga e execute importarHistorico no Apps Script. A pesquisa não consulta diretamente o Google Sheets.';}tb.innerHTML=items.slice(formsPage*50,(formsPage+1)*50).map(x=>`<tr><td>${when(x.resposta_em||x.recebido_em)}</td><td>${esc(x.mcid||'—')}</td><td>${esc(x.nome||'—')}${source==='novo'?(x.cadastro_status==='automatico'?'<small class="assist-auto-label">✓ Cadastro automático</small>':x.cadastro_status==='revisao'&&(!x.seller_id||!x.loja_id)?'<small class="assist-review-label">⚠ Revisão necessária</small>':(x.cadastro_status==='manual'||x.cadastro_status==='revisao'&&x.seller_id&&x.loja_id)?'<small class="assist-manual-label">Cadastro assistido</small>':'<small class="muted">Aguardando cadastro</small>'):''}</td><td><div class="summary">${esc(x.resumo||'Sem resumo')}</div></td><td><button class="button-secondary" data-open-form="${esc(x.id)}">${source==='historico'?'Consultar':'Conferir'}</button></td></tr>`).join('')||'<tr><td colspan="5">Nenhuma resposta encontrada.</td></tr>'}
function formAnswerHtml(v){const raw=Array.isArray(v)?v.join(', '):typeof v==='object'?JSON.stringify(v):String(v??'');const links=parseDriveLinks(raw);if(links.length)return drivePreviewHtml(links);const parts=raw.split(/[\n;,]+/).map(x=>x.trim()).filter(Boolean);return parts.length&&parts.every(part=>!!safeUrl(part))?parts.map(url=>`<a href="${esc(safeUrl(url))}" target="_blank" rel="noopener noreferrer">Abrir link do formulário ↗</a>`).join('<p></p>'):esc(raw)}
// v0.27 (anexos): extrai links Drive do campo de evidências do Forms, mesmo em arrays,
// textos separados por vírgula, links Markdown ou HTML. Só permite HTTPS Google Drive/Docs.
function driveLink(raw){try{const u=new URL(String(raw||'').trim());return u.protocol==='https:'&&['drive.google.com','docs.google.com'].includes(u.hostname.toLowerCase())?u.href:null}catch{return null}}
function parseDriveLinks(raw){
  const text=Array.isArray(raw)?raw.join(', '):typeof raw==='object'?JSON.stringify(raw??''):String(raw??'');
  const found=text.match(/https:\/\/(?:drive|docs)\.google\.com\/[^\s,;<>"'\]\)]+/gi)||[];
  return unique(found.map(v=>driveLink(v.replace(/[.!?]+$/,''))).filter(Boolean));
}
function formDriveLinks(entry){
  const hits=[];
  for(const [name,raw] of Object.entries(entry?.respostas||{})){
    // Evita interpretar links de outras perguntas (como sites de contato) como anexos.
    if(/(print|document|anex|imagem|foto|comprovant|evidenc|arquivo|drive)/.test(normFormKey(name)))hits.push(...parseDriveLinks(raw));
  }
  return unique(hits);
}
function drivePreviewHtml(urls,removable=false){
  return urls.length?urls.map((url,i)=>`<div class="drive-row"><span class="drive-index">${i+1}</span><div class="drive-row-body"><strong>Documento ${i+1}</strong><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">Abrir no Google Drive ↗</a><small title="${esc(url)}">${esc(url)}</small></div>${removable?`<button type="button" class="button-secondary drive-remove" data-drive-remove="${i}" aria-label="Remover documento ${i+1}">Remover</button>`:''}</div>`).join(''):'<p class="muted">Nenhum link selecionado.</p>';
}
function selectedDriveLinks(text){
  const parts=String(text||'').split(/[\n,;]+/).map(x=>x.trim()).filter(Boolean);
  if(parts.length>30)throw Error('Selecione no máximo 30 links do Drive por ticket.');
  const urls=unique(parts.map(raw=>{const url=driveLink(raw);if(!url)throw Error('Link inválido: informe somente URLs HTTPS do Google Drive ou Google Docs, uma por linha ou separadas por vírgula.');if(url.length>2000)throw Error('Um link ultrapassa o limite de 2.000 caracteres.');return url}));
  return urls;
}
function normFormKey(value){return String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()}
function formValue(answers, prefixes){const rows=Object.entries(answers||{}).map(([k,v])=>({key:normFormKey(k),value:Array.isArray(v)?v.join('; '):String(v??'').trim()}));for(const p of prefixes){const k=normFormKey(p),exact=rows.find(r=>r.key===k&&r.value);if(exact)return exact.value;const prefix=rows.find(r=>r.key.startsWith(k)&&r.value);if(prefix)return prefix.value}return ''}
function normMcid(raw){const v=String(raw??'').trim();return !v||['XXX','N/A','NA','SEM MCID','NÃO POSSUI','NAO POSSUI','-'].includes(v.toUpperCase())?'':v}
function digits(raw){return String(raw??'').replace(/\D/g,'')}
function formDraft(x){const a=x.respostas||{};return {nome:formValue(a,['Nome Completo','Seu nome inteiro'])||x.nome||'',telefone:formValue(a,['Telefone de Contato','Telefone / WhatsApp','Telefone Cadastrado na Amazon']),email:formValue(a,['Endereço de Email da sua Conta Amazon','E-mail']),mcid:normMcid(formValue(a,['MCID','Codigo do vendedor'])||x.mcid),cnpj:formValue(a,['Número CNPJ','CNPJ']),loja:formValue(a,['Nome da sua Loja Amazon','Nome da loja']),emailConta:formValue(a,['Endereço de Email da sua Conta Amazon','Email da conta Amazon'])};}
function showFormEntry(id){if(!isAdmin())return;
  const x=choose(formEntries,id);if(!x)return;
  const historic=formSource(x)==='historico', draft=formDraft(x), validMcid=normMcid(draft.mcid);
  const matching=stores.filter(s=>validMcid&&normMcid(s.mcid).toLowerCase()===validMcid.toLowerCase());
  const fields=Object.entries(x.respostas||{}).map(([k,v])=>`<div class="list-line"><b>${esc(k)}</b><p style="white-space:pre-wrap;overflow-wrap:anywhere">${formAnswerHtml(v)}</p></div>`).join('');
  const person=choose(people,x.seller_id),store=choose(stores,x.loja_id);
  // v0.24: Processamento na mesma janela, sem exigir abrir a tela de Tickets.
  const triage=historic?'<p class="muted">Registro histórico somente para consulta. Não gera pendência nem ticket automaticamente.</p>':'';
  const storesForPerson=person?stores.filter(s=>s.seller_id===person.id):[];
  const storeChoices=storesForPerson.map(s=>({value:s.id,label:`${s.mcid||'XXX'} · ${s.nome_loja||'Loja sem nome'}${s.cnpj?' · CNPJ '+s.cnpj:''}`}));
  const cnpj=digits(draft.cnpj);
  const possibleStores=stores.filter(s=>(validMcid&&normMcid(s.mcid).toLowerCase()===validMcid.toLowerCase())||(cnpj&&digits(s.cnpj)===cnpj));
  const conflicts=possibleStores.filter(s=>person&&s.seller_id!==person.id);
  const cadastroNote=x.cadastro_status==='automatico'?'<div class="assist-auto-note"><strong>✓ Cadastro automático confirmado</strong><p>A pessoa e a loja foram localizadas ou criadas pelo Supabase. Confira o vínculo e prossiga diretamente para o ticket.</p></div>':x.cadastro_status==='revisao'&&(!person||!store)?`<div class="assist-review-note"><strong>⚠ Intervenção manual necessária</strong><p>${esc(x.cadastro_motivo||'Há informações que precisam ser conferidas antes de vincular a pessoa e a loja.')}</p></div>`:(x.cadastro_status==='manual'||x.cadastro_status==='revisao'&&person&&store)?'<div class="assist-manual-note">Cadastro assistido iniciado. Conclua as etapas faltantes e depois crie o ticket.</div>':'';
  const assist=historic?'':`<section class="subsection assisted-registration" id="assistedRegistration">${cadastroNote}${healthPanel?.retryMarkup(x)||''}<div class="assist-heading"><div><h3>Cadastro de pessoa e loja</h3><p class="muted">Identificação automática primeiro; conferência manual apenas para pendências. O ticket é registrado aqui, sem sair desta janela.</p></div><span class="tag">${store?'Pessoa e loja vinculadas':person?'Pessoa vinculada':'Cadastro pendente'}</span></div>
  <div class="assist-person-block"><h4>1. Pessoa (seller)</h4>${person?`<div class="assist-linked"><b>${esc(person.nome)}</b><small>${esc(person.email||'Sem e-mail')} · ${esc(person.telefone||'Sem telefone')}</small><span class="status final">Vinculada</span></div>`:`<div class="assist-grid"><label>Nome do seller<input id="assistName" value="${esc(draft.nome)}" placeholder="Nome completo" autocomplete="off"></label><label>E-mail da pessoa (confirmar)<input id="assistEmail" type="email" value="${esc(draft.email)}" placeholder="Confirme se é o e-mail do seller"></label><label>Telefone / WhatsApp<input id="assistPhone" value="${esc(draft.telefone)}"></label><label>Buscar pessoa existente<input id="assistPersonQuery" placeholder="Nome, e-mail ou telefone" autocomplete="off"><div id="assistPersonResults" class="assist-search-results hidden"></div></label><input type="hidden" id="assistSelectedPerson" value=""><small class="assist-span" id="assistPersonHint">Se a pessoa já existir, encontre e selecione o cadastro para não duplicar.</small></div>`}</div>
  <div class="assist-store-block"><h4>2. Loja Amazon ${person?'':'· disponível após vincular o seller'}</h4>${store?`<div class="assist-linked"><b>${esc(store.mcid||'XXX · Sem MCID')}</b><small>${esc(store.nome_loja||'Sem nome')} · ${esc(store.cnpj||'CNPJ não informado')}</small><span class="status final">Vinculada</span></div>`:`<div class="assist-grid"><label>MCID <small class="muted">Deixe vazio se o seller ainda não possui conta.</small><input id="assistMcid" value="${esc(validMcid)}" placeholder="XXX não será gravado" ${person?'':'disabled'}></label><label>CNPJ <small class="muted">Obrigatório caso não exista MCID.</small><input id="assistCnpj" value="${esc(draft.cnpj)}" placeholder="14 dígitos" ${person?'':'disabled'}></label><label>Nome da loja<input id="assistStoreName" value="${esc(draft.loja)}" ${person?'':'disabled'}></label><label>E-mail da conta Amazon<input id="assistStoreEmail" type="email" value="${esc(draft.emailConta)}" ${person?'':'disabled'}></label><label>Situação da conta<select id="assistAccountStatus" ${person?'':'disabled'}><option value="">Não informada</option><option value="Conta não criada" ${!validMcid?'selected':''}>Conta não criada</option><option value="Criação em andamento">Criação em andamento</option><option value="Criação bloqueada">Criação bloqueada</option><option value="Conta ativa">Conta ativa</option></select></label><label>Loja já cadastrada<select id="assistExistingStore" ${person?'':'disabled'}>${opts(storeChoices,'','Criar nova loja / identificar por MCID')}</select></label></div>${conflicts.length?`<p class="assist-warning">Atenção: MCID/CNPJ encontrado em cadastro de outra pessoa. Confirme os vínculos antes de prosseguir.</p>`:''}`}</div>
  <div class="assist-actions"><button type="button" class="primary" id="assistCreatePerson" ${person?'disabled':''}>${person?'Seller já vinculado':'Criar seller'}</button><button type="button" class="button-secondary" id="assistCreateStore" ${!person||store?'disabled':''}>${store?'Loja já vinculada':'Criar e vincular loja'}</button></div>
  <div id="assistFeedback" role="status" class="feedback"></div>
  <p class="assist-footnote">Após criar ou escolher o ticket, o sistema processa o formulário automaticamente, na mesma transação.</p></section>`;
  const storeCases=store?cases.filter(c=>c.loja_id===store.id && c.seller_id===person?.id):[];
  const formTicketText=formValue(x.respostas,['ID de Todos Seus Chamados Referente a Esse Caso','ID do último chamado aberto','ID do chamado']);
  const suggestedCentralIds=/^(não aplic[aá]vel|nao aplicavel|n\/?a|na|sem chamados?)$/i.test(formTicketText.trim())?'':formTicketText;
  const caseDescription=formValue(x.respostas,['Descrição do Caso','Resumo do caso','Descreva o caso'])||x.resumo||'';
  const caseTitle=String(x.resumo||caseDescription||'').replace(/\s+/g,' ').trim().slice(0,180);
  const linksOriginais=formDriveLinks(x);
  const processed=x.status==='processado';
  const linkedCase=choose(cases,x.chamado_id);
  const caseOptions=storeCases.map(c=>({value:c.id,label:`${c.titulo} · ${c.status} · ${ticketFor(c).map(t=>'#'+t.ticket_id).join(', ')||'Sem ticket'}`}));
  const caseStep=historic?'':`<div class="assist-case-block"><h4>3. Ticket interno e finalização</h4>${processed?`<div class="assist-done"><strong>Formulário processado com sucesso</strong><p>${linkedCase?`Ticket: ${esc(linkedCase.titulo)}`:'Ticket vinculado: '+esc(x.chamado_id||'Não encontrado no carregamento')}. Pessoa e loja permanecem vinculadas.</p>${linkedCase?`<div class="drive-form-section"><h4>Anexos recebidos no formulário</h4>${drivePreviewHtml(linksOriginais)}${linksOriginais.length?`<button type="button" class="button-secondary" id="assistImportDrive">Importar links do Forms para este ticket</button>`:''}</div><button type="button" class="button-secondary" data-open-case="${esc(linkedCase.id)}">Abrir ticket cadastrado</button>`:''}</div>`:store?`<form id="assistCaseForm" class="form-grid"><label class="full">Ticket interno desta loja (opcional — selecione para evitar duplicar)<select id="assistCaseExisting" name="caso_existente_id">${opts(caseOptions,x.chamado_id||'','Criar novo ticket para este formulário')}</select></label><label class="full">IDs dos chamados anteriores na Seller Central (evidências do seller)<textarea name="chamados_seller_central" placeholder="Ex.: 22812266091 / 22691499611">${esc(suggestedCentralIds)}</textarea><small class="muted">Informados pelo seller no Forms. São chamados da Seller Central, NÃO tickets Zendesk. Separe por /, vírgula ou espaço. Também podem ser adicionados a um ticket já existente.</small></label><div class="full drive-form-section"><h4>Imagens e documentos do Google Drive</h4><p class="muted">Os links enviados pelo seller foram identificados automaticamente. Confira, abra ou remova links e acrescente outros. Os links selecionados ficarão salvos na ficha do ticket junto com as evidências.</p><label class="full">Links do Drive / Google Docs (um por linha ou separados por vírgula)<textarea id="assistDriveLinks" name="links_drive" placeholder="https://drive.google.com/open?id=...">${esc(linksOriginais.join('\n'))}</textarea></label><div id="assistDrivePreview" class="drive-preview" aria-live="polite"></div><div class="feedback" id="assistDriveFeedback"></div></div><div id="assistCaseNewFields" class="assist-case-new full"><div class="form-grid"><label class="full">Título do ticket<input name="titulo" value="${esc(caseTitle)}" maxlength="200" required placeholder="Descreva o motivo do chamado"></label><label>Status inicial<select name="status">${statusOptions('Aguardando Amazon')}</select></label><label class="full">Resumo editável<textarea name="resumo">${esc(x.resumo||'')}</textarea></label><label class="full">Descrição original do seller<textarea name="descricao_original">${esc(caseDescription)}</textarea></label>${categoryFields()}<label class="full">Observações internas<textarea name="observacoes_internas" placeholder="Anotações da equipe (opcional)"></textarea></label><div class="full assist-ticket-meeting"><label class="assist-zendesk-field">Números de tickets Zendesk já recebidos (opcional)<textarea name="tickets" placeholder="Informe somente tickets Zendesk, se já existirem" aria-describedby="assistZendeskHint"></textarea><small class="muted" id="assistZendeskHint">Não preenchemos esse campo com o Forms. Cadastre aqui apenas o número que a equipe recebeu do Zendesk após abrir o atendimento especial; pode adicionar depois na ficha do ticket.</small></label><div class="assist-meeting-field"><span id="assistMeetingLabel">Reunião Amazon</span><label class="meeting-check" title="Incluir na reunião Amazon"><input type="checkbox" name="importante_reuniao" value="true" aria-labelledby="assistMeetingLabel"><span class="meeting-indicator" aria-hidden="true"></span></label></div></div></div></div><div class="form-actions full"><button class="primary" id="assistFinish" type="submit">Criar ticket, vincular e processar formulário</button></div><div class="feedback full" id="assistCaseFeedback" role="status"></div></form>`:`<p class="muted">Conclua a pessoa e a loja nas etapas acima. Os campos do ticket serão liberados aqui automaticamente.</p>`}</div>`;
  const evidenceOverview=linksOriginais.length?`<div class="subsection"><h3>Links recebidos do seller (${linksOriginais.length})</h3>${drivePreviewHtml(linksOriginais)}</div>`:'';
  const stepText=historic?'Consulta ao histórico':processed?'Ticket processado':x.cadastro_status==='automatico'?'Cadastro automático concluído · ticket aguardando criação':x.cadastro_status==='revisao'&&(!person||!store)?'Cadastro precisa de revisão':'Conferência e cadastro completo';
  modal(historic?'Consulta ao histórico':'Formulário para conferência',`MCID: ${x.mcid||'não informado'} · ${historic?'Histórico antigo':x.status}`,`<div class="detail-box"><b>${esc(stepText)}</b><p>${historic?'Resposta original preservada para consulta.':processed?'Pessoa, loja e ticket já associados a este formulário.':'Com pessoa e loja já vinculadas, vá direto ao ticket. Se o cadastro automático não foi possível, confirme pessoa e loja antes. O formulário só será processado ao salvar o ticket.'}</p></div>${historic?'':assist.replace('</section>',`${caseStep}</section>`)}${triage}${(!store||historic)?evidenceOverview:''}<details class="subsection form-originals"><summary>Ver respostas originais do formulário</summary><div class="form-answers">${fields||'<p>Sem detalhes adicionais.</p>'}</div></details><div class="feedback" id="modalFeedback"></div>`);
  if(processed&&linkedCase&&$('assistImportDrive')){
    $('assistImportDrive').onclick=async()=>{
      const btn=$('assistImportDrive');btn.disabled=true;
      try{
        const {data,error}=await db.rpc('forms_importar_links_drive',{p_entrada_id:x.id,p_links_drive:linksOriginais});
        if(error)throw error;
        await reload();showFormEntry(id);
        modalAlert(`${data?.links_adicionados||0} link(s) importado(s). Os já existentes não foram duplicados.`);
      }catch(err){btn.disabled=false;modalAlert('Não foi possível importar: '+err.message,true)}
    };
  }
  if(historic||processed)return;
  if(store){
    const form=$('assistCaseForm'),existing=$('assistCaseExisting'),fieldsBox=$('assistCaseNewFields'),finish=$('assistFinish');
    const updateCaseChoice=()=>{
      const linking=!!existing.value;
      fieldsBox.classList.toggle('hidden',linking);
      fieldsBox.querySelectorAll('input,textarea,select').forEach(el=>el.disabled=linking);
      finish.textContent=linking?'Vincular ticket existente e processar formulário':'Criar ticket, vincular e processar formulário';
    };
    const driveArea=$('assistDriveLinks'),drivePreview=$('assistDrivePreview'),driveFeedback=$('assistDriveFeedback');
    const renderDrive=()=>{try{const urls=selectedDriveLinks(driveArea.value);drivePreview.innerHTML=drivePreviewHtml(urls,true);driveFeedback.textContent=`${urls.length} link(s) selecionado(s) para o ticket.`;driveFeedback.classList.remove('error')}catch(err){drivePreview.innerHTML='';driveFeedback.textContent=err.message;driveFeedback.classList.add('error')}};
    driveArea.addEventListener('input',renderDrive);
    drivePreview.addEventListener('click',e=>{const btn=e.target.closest('[data-drive-remove]');if(!btn)return;try{const arr=selectedDriveLinks(driveArea.value);arr.splice(Number(btn.dataset.driveRemove),1);driveArea.value=arr.join('\n');renderDrive()}catch(err){driveFeedback.textContent=err.message;driveFeedback.classList.add('error')}});
    renderDrive();
    initCategoryFields();
    existing.addEventListener('change',updateCaseChoice);updateCaseChoice();
    form.onsubmit=async e=>{
      e.preventDefault();
      const f=new FormData(form),existingCase=String(f.get('caso_existente_id')||'');
      let linksDrive;try{linksDrive=selectedDriveLinks(f.get('links_drive'))}catch(err){return assistNotice(err.message,true)}
      const title=String(f.get('titulo')||'').trim();
      if(!existingCase&&(title.length<3||title.length>200))return assistNotice('Informe um título de 3 a 200 caracteres.',true);
      const values={
        p_entrada_id:x.id,p_caso_existente_id:existingCase||null,
        p_titulo:existingCase?null:title,
        p_resumo:existingCase?null:String(f.get('resumo')||'').trim()||null,
        p_descricao_original:existingCase?null:String(f.get('descricao_original')||'').trim()||null,
        p_status:existingCase?'Aguardando Amazon':String(f.get('status')||'Aguardando Amazon'),
        p_categoria_id:existingCase?null:f.get('categoria_id')||null,
        p_observacoes_internas:existingCase?null:String(f.get('observacoes_internas')||'').trim()||null,
        p_importante_reuniao:!existingCase&&f.get('importante_reuniao')==='true',
        p_tickets:existingCase?null:String(f.get('tickets')||'').trim()||null,
        p_chamados_seller_central:String(f.get('chamados_seller_central')||'').trim()||null,
        p_links_drive:linksDrive
      };
      await assistRpc('forms_criar_caso_processar_v3',values,id,existingCase?'Ticket existente vinculado; formulário processado.':'Ticket criado e vinculado; formulário processado.');
    };
  }
  if(!person){
    const query=$('assistPersonQuery'),results=$('assistPersonResults'),select=$('assistSelectedPerson'),hint=$('assistPersonHint'),create=$('assistCreatePerson');
    const search=()=>{
      select.value='';create.textContent='Criar seller';
      hint.textContent='Confira se já existe um cadastro antes de criar um novo.';
      const q=normFormKey(query.value),qNumbers=digits(query.value);
      if(q.length<2&&!possibleStores.length){results.classList.add('hidden');return}
      const pinned=people.filter(p=>possibleStores.some(st=>st.seller_id===p.id));
      const matches=people.filter(p=>!pinned.some(z=>z.id===p.id)&&
        (normFormKey(`${p.nome} ${p.email||''} ${p.telefone||''}`).includes(q)||
         (qNumbers.length>=4&&digits(p.telefone).includes(qNumbers))));
      const found=[...pinned,...matches].slice(0,12);
      results.innerHTML=found.length?found.map(p=>`<button type="button" data-assist-person="${esc(p.id)}"><b>${esc(p.nome)}</b><small>${esc(p.email||'Sem e-mail')} · ${esc(p.telefone||'Sem telefone')}</small></button>`).join(''):'<p class="muted">Nenhuma pessoa encontrada.</p>';
      results.classList.remove('hidden');
    };
    query.addEventListener('input',search);
    results.addEventListener('click',e=>{const btn=e.target.closest('[data-assist-person]');if(!btn)return;const p=choose(people,btn.dataset.assistPerson);if(!p)return;select.value=p.id;query.value=p.nome;results.classList.add('hidden');hint.textContent=`Selecionado: ${p.nome}. O cadastro existente será vinculado sem duplicar.`;create.textContent='Vincular pessoa existente'});
    // Busca inicial para ajudar a localizar duplicidades pelo nome, sem vincular automaticamente.
    query.value=draft.nome;search();if(possibleStores.length)hint.textContent='Já existe loja com este MCID/CNPJ. Confira a pessoa sugerida antes de criar outra.';
    create.onclick=async()=>{
      const existing=select.value,name=$('assistName').value.trim(),email=$('assistEmail').value.trim(),telefone=$('assistPhone').value.trim();
      if(!existing&&name.length<3)return assistNotice('Informe o nome completo do seller.',true);
      if(!existing&&email&&!$('assistEmail').checkValidity())return assistNotice('Confira o e-mail informado.',true);
      if(!existing){const duplicates=people.filter(p=>(email&&p.email?.trim().toLowerCase()===email.toLowerCase())||(digits(telefone).length>=10&&digits(p.telefone)===digits(telefone)));if(duplicates.length)return assistNotice('Há pessoa cadastrada com este e-mail ou telefone. Localize e selecione a pessoa existente.',true)}
      await assistRpc('forms_confirmar_seller',{p_entrada_id:x.id,p_nome:name,p_email:email||null,p_telefone:telefone||null,p_seller_existente_id:existing||null},id,existing?'Pessoa existente vinculada ao formulário.':'Seller criado e vinculado ao formulário.');
    };
  }
  if(person&&!store){
    $('assistExistingStore').onchange=()=>{$('assistCreateStore').textContent=$('assistExistingStore').value?'Vincular loja existente':'Criar e vincular loja'};
    $('assistCreateStore').onclick=async()=>{
      const mcid=normMcid($('assistMcid').value),cnpj=digits($('assistCnpj').value);
      if(!mcid&&cnpj.length!==14)return assistNotice('Sem MCID, informe um CNPJ com 14 dígitos para criar ou vincular a loja.',true);
      if(cnpj.length&&cnpj.length!==14)return assistNotice('O CNPJ informado deve ter exatamente 14 dígitos.',true);
      const email=$('assistStoreEmail').value.trim();if(email&&!$('assistStoreEmail').checkValidity())return assistNotice('Verifique o e-mail da conta Amazon.',true);
      const existing=$('assistExistingStore').value||null;
      if(!existing&&stores.some(s=>s.seller_id!==person.id&&((mcid&&normMcid(s.mcid).toLowerCase()===mcid.toLowerCase())||(!mcid&&cnpj&&digits(s.cnpj)===cnpj))))return assistNotice('MCID/CNPJ provisório encontrado em outra pessoa. Verifique o vínculo antes de cadastrar.',true);
      await assistRpc('forms_vincular_loja',{p_entrada_id:x.id,p_mcid:mcid||null,p_cnpj:cnpj||null,p_nome_loja:$('assistStoreName').value.trim()||null,p_email_conta:email||null,p_situacao_conta:$('assistAccountStatus').value||null,p_loja_existente_id:existing},id,existing?'Loja existente vinculada ao seller.':'Loja cadastrada e vinculada ao seller.');
    };
  }
}
function assistNotice(message,error=false){for(const id of ['assistFeedback','assistCaseFeedback']){const el=$(id);if(!el)continue;el.textContent=message;el.classList.toggle('error',error)}}
async function assistRpc(name,values,formId,success){const box=$('assistedRegistration'),buttons=box?.querySelectorAll('button');buttons?.forEach(b=>b.disabled=true);assistNotice('Salvando no Supabase de '+C.environment+'...');try{const {data,error}=await db.rpc(name,values);if(error)throw error;await reload();showFormEntry(formId);assistNotice(success)}catch(e){assistNotice('Falha ao registrar: '+e.message+(e.message?.includes('ids_chamados_seller_central')?' Execute a migração SQL 020 no Supabase de TESTES para restaurar a coluna de chamados Seller Central.':e.message?.includes('function')?' Verifique se executou a migração SQL 017 (anexos Drive), além da 016 (Seller Central separado do Zendesk), além da 014 e 012, no Supabase de TESTES.':''),true);buttons?.forEach(b=>b.disabled=false);if(choose(formEntries,formId)?.seller_id)$('assistCreatePerson')?.setAttribute('disabled','disabled')}}

function setNavFolder(id,open){const ids=['sp35Conferencia','sp35Administracao'];if(!ids.includes(id)||(id==='sp35Administracao'&&open&&!isAdmin()))return;const apply=(key,value)=>{const toggle=$(key+'Toggle'),links=$(key+'Links');if(!value&&links.contains(document.activeElement))toggle.focus({preventScroll:true});toggle.setAttribute('aria-expanded',String(value));links.setAttribute('aria-hidden',String(!value));links.inert=!value;links.classList.toggle('is-open',value)};if(open)ids.filter(key=>key!==id).forEach(key=>apply(key,false));apply(id,open)}
function switchView(name){if(name!=='dashboard'&&!isAdmin())return;document.querySelectorAll('.view').forEach(v=>v.classList.toggle('hidden',v.id!==`view-${name}`));document.querySelectorAll('.nav[data-view]').forEach(v=>{const selected=v.dataset.view===name;v.classList.toggle('active',selected);if(selected)v.setAttribute('aria-current','page');else v.removeAttribute('aria-current')});const item=document.querySelector('#navigation .nav[data-view="'+name+'"]');const folder=item?.closest('.sp35-folder');if(folder)setNavFolder(folder.id,true);const titles={dashboard:['Visão geral','Últimos chamados atualizados'],pessoas:['Pessoas e lojas','Cadastro individual e múltiplos MCIDs'],casos:['Tickets','Solicitações relacionadas por loja'],tratativas:['Tratativas','Registro manual de respostas e evidências'],reunioes:['Reuniões Amazon','Pauta e acompanhamento dos tickets'],formularios:['Formulários pendentes','Pessoa, loja e ticket no mesmo formulário'],admin:['Funcionários','Administração de acessos'],auditoria:['Registro de atividades','Histórico administrativo de alterações'],saude:['Saúde do sistema','Monitoramento técnico e recuperação de falhas'],operacional:['Gestão operacional','Conferência diária, cobranças e produtividade'],automacoes:['Automações','Modelos de mensagens e diagnóstico administrativo'],relatorios:['Relatórios gerenciais','Histórico, desempenho e exportações']};$('pageTitle').textContent=titles[name][0];$('pageSubtitle').textContent=titles[name][1];$('sidebar').classList.remove('open');if(ready&&isAdmin())renderSection(name);if(name==='dashboard'&&ready&&isAdmin())refreshDay();if(name==='admin')loadEmployees();if(name==='auditoria'){auditPage=0;loadAudit()}if(name==='saude'){healthPanel?.open();automacoes.load()}if(name==='operacional'){operacional.open();automacoes.load()}if(name==='automacoes')automacoes.open();if(name==='relatorios')relatorios.open();if(name==='reunioes')reunioes.open();}
function modal(title,subtitle,body){dirty=false;$('modalLayer').classList.remove('drawer');activeMetric=null;$('modalTitle').textContent=title;$('modalSubtitle').textContent=subtitle||'';$('modalContent').innerHTML=body;$('modalLayer').classList.remove('hidden')}
function closeModal(){dirty=false;$('modalLayer').classList.remove('drawer');activeMetric=null;$('modalLayer').classList.add('hidden');$('modalContent').innerHTML='';selectedCase=null}
function modalAlert(text,error=false){const el=$('modalFeedback');if(el){el.textContent=text;el.classList.toggle('error',error)}else msg(text,error)}
const statusOptions=s=>statusValues.map(x=>`<option value="${esc(x)}" ${s===x?'selected':''}>${esc(statusLabel(x))}</option>`).join('');
function personStoreTable(items){return items.length?'<div class="table-scroller"><table class="sp37-store-tickets"><thead><tr><th>MCID</th><th>Ticket(s) Zendesk</th><th>Situação da conta</th><th>Loja</th></tr></thead><tbody>'+items.map(s=>{const ts=cases.filter(c=>c.loja_id===s.id).flatMap(ticketFor);return '<tr><td>'+esc(s.mcid||'XXX · Sem MCID')+'</td><td class="sp37-ticket-links">'+([...new Map(ts.map(t=>[String(t.ticket_id),t])).values()].map(ticketLink).join(' · ')||'Sem ticket Zendesk')+'</td><td>'+esc(s.situacao_conta||'—')+'</td><td><button type="button" class="button-secondary" data-open-store="'+esc(s.id)+'">Ver loja</button></td></tr>'}).join('')+'</tbody></table></div>':'<p>Nenhuma loja cadastrada.</p>'}
function showPerson(id){if(!isAdmin())return;const p=choose(people,id);if(!p)return;const ss=stores.filter(s=>s.seller_id===id);modal('Ficha de pessoa',`${ss.length} loja(s) vinculada(s)`, `<form id="editPersonForm" class="form-grid"><label>Nome<input name="nome" value="${esc(p.nome)}" required></label><label>E-mail<input name="email" type="email" value="${esc(p.email||'')}"></label><label>Telefone<input name="telefone" value="${esc(p.telefone||'')}"></label><div class="form-actions"><button class="primary">Salvar pessoa</button><button type="button" class="sp-danger" data-delete-kind="sellers" data-delete-id="${esc(id)}">Excluir pessoa</button></div></form><div class="subsection"><h3>Lojas Amazon</h3>${personStoreTable(ss)}</div><div class="feedback" id="modalFeedback"></div>`);$('editPersonForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);await runSaving(async()=>{const {error}=await db.from('sellers').update({nome:f.get('nome').trim(),email:f.get('email').trim()||null,telefone:f.get('telefone').trim()||null}).eq('id',id);if(error)throw error},'Pessoa atualizada.');};}
function storeTicketTable(id){const s=choose(stores,id),rows=cases.filter(c=>c.loja_id===id);return rows.length?'<div class="table-scroller"><table class="sp37-store-tickets"><thead><tr><th>MCID</th><th>Ticket(s) Zendesk</th><th>Status</th><th>Resumo</th><th>Detalhes</th></tr></thead><tbody>'+rows.map(c=>'<tr><td>'+esc(s?.mcid||'Sem MCID')+'</td><td class="sp37-ticket-links">'+(ticketFor(c).map(ticketLink).join(' · ')||'Sem ticket Zendesk')+'</td><td>'+statusBadge(c.status)+'</td><td class="sp37-wrap-text"><strong>'+esc(c.titulo)+'</strong><p>'+esc(titleFor(c))+'</p></td><td><button type="button" class="button-secondary" data-open-case="'+esc(c.id)+'">Detalhes</button></td></tr>').join('')+'</tbody></table></div>':'<p>Sem tickets vinculados.</p>'}
function showStore(id){if(!isAdmin())return;const s=choose(stores,id);if(!s)return;const p=choose(people,s.seller_id);modal('Loja Amazon',`Pessoa: ${p?.nome||'—'}`,`<form id="editStoreForm" class="form-grid"><label>MCID (deixe vazio se não existir)<input name="mcid" value="${esc(s.mcid||'')}"></label><label>Nome da loja<input name="nome_loja" value="${esc(s.nome_loja||'')}"></label><label>CNPJ<input name="cnpj" value="${esc(s.cnpj||'')}"></label><label>E-mail Amazon<input name="email_conta" type="email" value="${esc(s.email_conta||'')}"></label><label>Situação da conta<select name="situacao_conta"><option value="">Não informada</option>${['Conta não criada','Criação em andamento','Criação bloqueada','Conta ativa'].map(v=>`<option value="${v}" ${s.situacao_conta===v?'selected':''}>${v}</option>`).join('')}</select></label><div class="form-actions"><button class="primary">Salvar loja</button><button type="button" class="sp-danger" data-delete-kind="lojas_amazon" data-delete-id="${esc(id)}">Excluir loja</button></div></form><div class="subsection"><h3>Tickets dessa loja</h3>${storeTicketTable(id)}</div><div id="modalFeedback" class="feedback"></div>`);$('editStoreForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);await runSaving(async()=>{const mcid=normMcid(f.get('mcid')),cnpj=digits(f.get('cnpj'));if(!mcid&&cnpj.length!==14)throw Error('Sem MCID, informe um CNPJ com 14 dígitos.');if(!mcid&&f.get('situacao_conta')==='Conta ativa')throw Error('Sem MCID, revise a situação da conta.');if(mcid&&stores.some(x=>x.id!==s.id&&normMcid(x.mcid).toLowerCase()===mcid.toLowerCase()))throw Error('Este MCID já existe em outra loja.');const {error}=await db.from('lojas_amazon').update({mcid:mcid||null,nome_loja:f.get('nome_loja').trim()||null,cnpj:cnpj||null,email_conta:f.get('email_conta').trim()||null,situacao_conta:f.get('situacao_conta')||null}).eq('id',id);if(error)throw error},'Loja atualizada.');};}
function newPerson(){if(!isAdmin())return;modal('Cadastrar pessoa','Dados pessoais não devem ser duplicados por loja.',`<form id="newPersonForm" class="form-grid"><label>Nome<input name="nome" required></label><label>E-mail<input name="email" type="email"></label><label>Telefone<input name="telefone"></label><div class="form-actions"><button class="primary">Cadastrar pessoa</button></div></form><div id="modalFeedback" class="feedback"></div>`);$('newPersonForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);await runSaving(async()=>{const {error}=await db.from('sellers').insert({nome:f.get('nome').trim(),email:f.get('email').trim()||null,telefone:f.get('telefone').trim()||null});if(error)throw error},'Pessoa cadastrada.');};}
function ticketOptions(excludeCase=null){return tickets.filter(t=>!excludeCase||t.chamado_id===excludeCase).map(t=>({value:t.id,label:'#'+t.ticket_id}));}
// Selectores hierarquicos baseados em parent_id; apenas o ID mais especifico e gravado.
function activeCategories(){return categories.filter(x=>x.ativo!==false)}
function childCategories(parent){return activeCategories().filter(x=>(x.parent_id||null)===(parent||null)).sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'))}
function categoryChain(id){const chain=[];let cur=choose(categories,id),guard=0;while(cur && guard++<8){chain.unshift(cur);cur=cur.parent_id?choose(categories,cur.parent_id):null}return chain.slice(0,3)}
function categoryFields(c=null){
  const chain=categoryChain(c?.categoria_id||null);
  const roots=childCategories(null);if(chain[0]&&!roots.some(x=>x.id===chain[0].id))roots.push(chain[0]);
  return `<div class="full category-panel"><div class="category-head"><strong>Classificação Amazon</strong><span class="muted small">Selecione em etapas ou pesquise pelo nome completo.</span></div><label class="full sp37-category-search">Pesquisar categoria ou subcategoria<input id="sp37CategorySearch" type="search" autocomplete="off" placeholder="Ex.: catálogo, estoque, alteração..."></label><div id="sp37CategoryMatches" class="sp37-category-matches hidden" aria-live="polite"></div><div class="category-grid">
    <label>1. Categoria<select id="categoriaNivel1" aria-label="Categoria Amazon">${opts(roots.map(x=>({value:x.id,label:x.nome})),chain[0]?.id||'','Selecione uma categoria')}</select></label>
    <label id="categoriaNivel2Field" class="hidden">2. Subcategoria<select id="categoriaNivel2" aria-label="Subcategoria Amazon" disabled><option value="">Selecione a categoria primeiro</option></select></label>
    <label id="categoriaNivel3Field" class="hidden">3. Subsubcategoria<select id="categoriaNivel3" aria-label="Terceiro nível Amazon" disabled><option value="">Selecione a subcategoria primeiro</option></select></label>
  </div><div class="category-hint" id="categoriaCaminho" aria-live="polite">Nenhuma categoria selecionada.</div>
  <input type="hidden" name="categoria_id" id="categoria_id" value="${esc(c?.categoria_id||'')}"></div>`;
}
function initCategoryFields(selectedId=null){
  const one=$('categoriaNivel1'),two=$('categoriaNivel2'),three=$('categoriaNivel3'),hidden=$('categoria_id'),hint=$('categoriaCaminho');
  const twoField=$('categoriaNivel2Field'),threeField=$('categoriaNivel3Field');
  if(!one||!two||!three||!hidden)return;const grid=one.closest('.category-grid'),search=$('sp37CategorySearch'),matches=$('sp37CategoryMatches');
  const chain=categoryChain(selectedId);let restoring=true;
  const includeSelected=(rows,level,parent)=>{const x=chain[level];return restoring&&x&&(x.parent_id||null)===(parent||null)&&!rows.some(y=>y.id===x.id)?[...rows,x]:rows};
  const refill=(el,rows,selected,placeholder,disabledMessage)=>{
    el.innerHTML=rows.length?opts(rows.map(x=>({value:x.id,label:x.nome})),selected,placeholder):`<option value="">${esc(disabledMessage)}</option>`;
    el.disabled=!rows.length;
  };
  const setVisibility=(which,visible)=>{
    which.classList.toggle('hidden',!visible);
    which.setAttribute('aria-hidden',String(!visible));
    grid.classList.toggle('has-subcategory',!twoField.classList.contains('hidden'));
    grid.classList.toggle('has-third-level',!threeField.classList.contains('hidden'));
  };
  const update=()=>{
    const id=(threeField.classList.contains('hidden')?'':three.value)||
      (twoField.classList.contains('hidden')?'':two.value)||one.value||null;
    hidden.value=id||'';
    hint.textContent=id?categoryPath(choose(categories,id)):'Nenhuma categoria selecionada.';
  };
  const chooseFirst=()=>{
    const children=one.value?includeSelected(childCategories(one.value),1,one.value):[];
    refill(two,children,'','Selecione uma subcategoria','Não se aplica');
    refill(three,[],'','','Não se aplica');
    setVisibility(twoField,children.length>0);
    setVisibility(threeField,false);
    update();
  };
  const chooseSecond=()=>{
    const children=two.value?includeSelected(childCategories(two.value),2,two.value):[];
    refill(three,children,'','Selecione a subsubcategoria','Não se aplica');
    setVisibility(threeField,children.length>0);
    update();
  };
  one.addEventListener('change',()=>{restoring=false;chooseFirst()});
  two.addEventListener('change',()=>{restoring=false;chooseSecond()});
  three.addEventListener('change',update);
  if(chain[0]){
    one.value=chain[0].id;
    chooseFirst();
    if(chain[1]){two.value=chain[1].id;chooseSecond();}
    if(chain[2])three.value=chain[2].id;
    update();
  }else{chooseFirst();}
  if(selectedId&&hidden.value!==selectedId){hidden.value=selectedId;hint.textContent='Classificação existente preservada. Selecione outra apenas se desejar alterar.';}restoring=false;
  function showMatches(){const q=search.value.trim();matches.classList.toggle('hidden',!q);if(!q){matches.textContent='';return}const rows=activeCategories().map(x=>({id:x.id,label:categoryPath(x)})).filter(x=>window.SellerProCategorySearch.matches(x.label,q)).sort((a,b)=>a.label.localeCompare(b.label,'pt-BR'));matches.innerHTML=rows.length?rows.map(x=>`<button type="button" class="button-secondary" data-sp37-category="${esc(x.id)}">${esc(x.label)}</button>`).join(''):'<p class="muted">Nenhuma categoria encontrada.</p>';}
  search.oninput=showMatches;matches.onclick=e=>{const b=e.target.closest('[data-sp37-category]');if(!b)return;const c=categoryChain(b.dataset.sp37Category);if(!c[0])return;one.value=c[0].id;chooseFirst();if(c[1]){two.value=c[1].id;chooseSecond()}if(c[2])three.value=c[2].id;update();search.value='';showMatches();hint.focus?.();};
}
function storeChoiceLabel(s){return [s.mcid||'Sem MCID',s.nome_loja||choose(people,s.seller_id)?.nome||'Loja sem nome'].join(' — ')}
function initStorePicker(){const input=$('sp37StoreSearch'),select=$('sp37StoreSelect'),hint=$('sp37StoreSearchHint');if(!input||!select)return;input.oninput=()=>{const q=input.value.trim(),old=select.value,found=stores.filter(s=>window.SellerProCategorySearch.matches([storeChoiceLabel(s),choose(people,s.seller_id)?.nome,s.email_conta,s.cnpj].filter(Boolean).join(' '),q));select.innerHTML=opts(found.map(s=>({value:s.id,label:storeChoiceLabel(s)})),found.some(s=>s.id===old)?old:'','Selecionar loja...');select.value=found.some(s=>s.id===old)?old:'';hint.textContent=found.length?found.length+' loja(s) encontrada(s). Escolha a opção desejada.':'Nenhuma loja encontrada. Altere a pesquisa.'};select.onchange=()=>{const s=choose(stores,select.value);if(s)hint.textContent='Selecionada: '+storeChoiceLabel(s)}}
function caseFormBody(c=null){return `<form id="editCaseForm" class="form-grid"><label class="full">Título<input name="titulo" value="${esc(c?.titulo||'')}" required maxlength="200"></label><div class="sp37-store-picker"><label>Pesquisar loja (MCID, nome ou seller)<input id="sp37StoreSearch" type="search" autocomplete="off" placeholder="Digite o MCID ou nome da loja"></label><label>Loja (MCID)<select name="loja_id" id="sp37StoreSelect" required>${opts(stores.map(s=>({value:s.id,label:storeChoiceLabel(s)})),c?.loja_id||'', 'Selecionar loja...')}</select></label><small id="sp37StoreSearchHint" class="muted" aria-live="polite">Selecione uma loja existente.</small></div><label>Status<select name="status">${statusOptions(c?.status||'Aguardando Amazon')}</select></label><label class="full">Resumo editável<textarea name="resumo">${esc(c?.resumo||titleFor(c||{}))}</textarea></label><label class="full">Descrição original do seller<textarea name="descricao_original">${esc(c?.descricao_original||'')}</textarea></label><label class="full">Chamados anteriores via Seller Central (IDs informados pelo seller)<textarea name="ids_chamados_seller_central" placeholder="22812266091 / 22691499611">${esc(c?.ids_chamados_seller_central||'')}</textarea><small class="muted">Evidência das tentativas de resolução feitas pelo seller. Não são tickets Zendesk.</small></label>${categoryFields(c)}<label class="full">Observações internas<textarea name="observacoes_internas">${esc(c?.observacoes_internas||'')}</textarea></label><label><span>Reunião com Amazon</span><select name="importante_reuniao"><option value="false" ${!c?.importante_reuniao?'selected':''}>Não</option><option value="true" ${c?.importante_reuniao?'selected':''}>Sim</option></select></label><div class="form-actions"><button class="primary">${c?'Salvar alterações':'Cadastrar ticket'}</button></div></form><div id="modalFeedback" class="feedback"></div>`}
function categoryPath(row){const path=[row.nome];let cur=row;let guard=0;while(cur.parent_id&&guard++<5){cur=choose(categories,cur.parent_id);if(!cur)break;path.unshift(cur.nome)}return path.join(' › ')}
function openCaseForm(id=null){if(!isAdmin())return;const c=choose(cases,id);modal(c?'Editar ticket':'Novo ticket',c?'As alterações ficam no ambiente '+C.environment+'.':'Selecione uma loja existente; o ticket ficará associado ao MCID.',caseFormBody(c));initCategoryFields(c?.categoria_id||null);initStorePicker();$('editCaseForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);const store=choose(stores,f.get('loja_id'));if(!store)return modalAlert('Selecione uma loja válida.',true);let centralIds;try{centralIds=normalizeCentralIds(f.get('ids_chamados_seller_central'))}catch(err){return modalAlert(err.message,true)}const payload={titulo:f.get('titulo').trim(),loja_id:store.id,seller_id:store.seller_id,status:f.get('status'),descricao_original:f.get('descricao_original').trim()||null,observacoes_internas:f.get('observacoes_internas').trim()||null,importante_reuniao:f.get('importante_reuniao')==='true',categoria_id:f.get('categoria_id')||null,ids_chamados_seller_central:centralIds};if(hasResumo)payload.resumo=f.get('resumo').trim()||null;const now=new Date().toISOString();payload.atualizado_em=now;payload.finalizado_em=closedStatus(payload.status)?(c&&closedStatus(c.status)?c.finalizado_em||now:now):null;await runSaving(async()=>{let q=c?db.from('chamados').update(payload).eq('id',id):db.from('chamados').insert(payload);const {error}=await q;if(error)throw error},c?'Ticket atualizado.':'Ticket cadastrado.');};}
function showCase(id){if(!isAdmin())return;const c=choose(cases,id);if(!c)return;selectedCase=id;const st=storeFor(c),p=personFor(c),ts=ticketFor(c);const relevant=byHistory.get(id)||[];const docs=attachments.filter(a=>a.chamado_id===id);modal('Detalhes do ticket',`${st?.mcid||'XXX · Sem MCID'} · ${p?.nome||'Pessoa não vinculada'}`,`<div class="detail-grid"><div class="detail-box"><small>Status</small>${statusBadge(c.status)}</div><div class="detail-box"><small>Aberto em</small>${date(c.criado_em)}</div><div class="detail-box"><small>Tempo do ticket</small>${Math.max(0,Math.floor(((c.finalizado_em&&closedStatus(c.status)?new Date(c.finalizado_em):new Date())-new Date(c.criado_em))/86400000))} dias</div><div class="detail-box"><small>Reunião Amazon</small>${meeting(c)?'Sim':'Não'}</div><div class="detail-box"><small>Última atualização registrada</small>${when(refreshed(c))}</div><div class="detail-box"><small>Categoria</small>${esc(categoryPath(choose(categories,c.categoria_id)||{nome:'Não definida'}))}</div></div>${operacional.caseMarkup(c)}<div class="subsection"><h3>${esc(c.titulo)}</h3><p style="white-space:pre-wrap">${esc(titleFor(c))}</p><div class="inline-actions"><button class="button-secondary" id="editCaseButton">Editar ticket</button><button type="button" class="button-secondary" data-sp35-case="${esc(id)}">Gerar mensagem</button><button type="button" class="sp-danger" data-delete-kind="chamados" data-delete-id="${esc(id)}">Excluir ticket</button><button class="primary" id="addTicketButton">+ Novo ticket / reabertura</button></div></div><div class="subsection"><h3>Chamados anteriores via Seller Central (${centralIdsFor(c).length})</h3><p class="muted">IDs informados pelo seller para comprovar tentativas de resolução direta com a Amazon. Não são tickets Zendesk.</p>${centralIdsFor(c).length?centralIdsFor(c).map(n=>`<div class="list-line"><b>#${esc(n)}</b> · Seller Central</div>`).join(''):'<p>Nenhum chamado anterior informado.</p>'}</div><div class="subsection"><h3>Tickets Zendesk (${ts.length})</h3>${ts.map(t=>{const previous=choose(tickets,t.ticket_anterior_id);const url=ticketUrl(t);return `<div class="list-line"><b>${ticketLink(t)}</b> ${previous?`<span class="muted">↳ Vinculado ao #${esc(previous.ticket_id)}</span>`:''}${t.motivo_vinculo?`<p>${esc(t.motivo_vinculo)}</p>`:''}${url?` <a href="${esc(url)}" rel="noopener noreferrer" target="_blank">Abrir no Zendesk ↗</a>`:''}</div>`}).join('')||'<p>Nenhum ticket vinculado.</p>'}</div><div class="subsection"><h3>Tratativas manuais (${relevant.length})</h3>${relevant.map(t=>`<div class="list-line"><b>${esc(t.autor_tipo)}</b> · <small>${when(t.criado_em)}</small><p style="white-space:pre-wrap">${esc(t.mensagem||'')}</p>${docs.filter(a=>a.tratativa_id===t.id).map(a=>fileLink(a)).join('')}</div>`).join('')||'<p>Nenhuma tratativa registrada.</p>'}<button class="button-secondary" id="addTreatmentButton">+ Registrar tratativa</button></div><div class="subsection"><h3>Imagens e documentos do Drive (${docs.length})</h3><p class="muted">Evidências do formulário e links acrescentados pela equipe. Abrir um link exige permissão de acesso no Google Drive.</p>${docs.map(fileLink).join('')||'<p>Sem anexos cadastrados.</p>'}<button class="button-secondary" id="addAttachmentButton">+ Adicionar outros links do Drive</button></div><div id="modalFeedback" class="feedback"></div>`);drawer(c,relevant,docs);operacional.fillCase(id);$('editCaseButton').onclick=()=>openCaseForm(id);$('addTicketButton').onclick=()=>addTicket(id);$('addTreatmentButton').onclick=()=>addTreatment(id);$('addAttachmentButton').onclick=()=>addAttachment(id)}
function fileLink(a){const url=driveLink(a.url_arquivo)||safeUrl(a.url_arquivo);return url?`<div class="list-line"><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">📎 ${esc(a.nome_arquivo||'Abrir documento')} ↗</a><small class="drive-stored-url" title="${esc(url)}">${esc(url)}</small></div>`:`<p class="muted">Link inválido: ${esc(a.nome_arquivo||'arquivo')}</p>`}
function addTicket(caseId){const c=choose(cases,caseId);const all=ticketOptions();modal('Novo ticket Zendesk','Use somente tickets do Zendesk recebidos pela equipe após abrir o atendimento especial. Chamados anteriores da Seller Central pertencem ao campo separado no ticket.',`<form id="ticketForm" class="form-grid"><label>Número do ticket<input name="ticket_id" id="ticketIdInput" required placeholder="Ex.: 2316"></label><label>Link Zendesk (gerado automaticamente)<input name="url_ticket" id="ticketUrlPreview" type="url" readonly placeholder="https://amazonlatam.zendesk.com/hc/pt-br/requests/..."></label><label>Ticket anterior<select name="ticket_anterior_id">${opts(all,'','Nenhum (ticket original)')}</select></label><label>Motivo do vínculo<input name="motivo_vinculo" placeholder="Reabertura por problema não resolvido"></label><div class="form-actions"><button class="primary">Salvar ticket</button></div></form><div id="modalFeedback" class="feedback"></div>`);const ticketIdInput=$('ticketIdInput'), ticketUrlPreview=$('ticketUrlPreview'); const syncTicketUrl=()=>{const tid=ticketIdInput.value.trim().replace(/^#/,'').replace(/[^0-9]/g,''); ticketUrlPreview.value=tid?zendeskUrl(tid):''}; ticketIdInput.addEventListener('input',syncTicketUrl); syncTicketUrl(); $('ticketForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),tid=String(f.get('ticket_id')).trim().replace(/^#/,'').replace(/[^0-9]/g,'');if(!tid)return modalAlert('Informe um número de ticket válido.',true);if(tickets.some(t=>t.ticket_id===tid))return modalAlert('Este ID Zendesk já foi cadastrado.',true);const previous=choose(tickets,f.get('ticket_anterior_id'));if(previous&&storeFor(choose(cases,previous.chamado_id)||{})?.id!==storeFor(c)?.id)return modalAlert('Por segurança, só é possível vincular tickets da mesma loja.',true);const payload={chamado_id:caseId,ticket_id:tid,url_ticket:zendeskUrl(tid),ticket_anterior_id:f.get('ticket_anterior_id')||null,motivo_vinculo:String(f.get('motivo_vinculo')).trim()||null};await runSaving(async()=>{const {error}=await db.from('tickets_zendesk').insert(payload);if(error)throw error},'Ticket vinculado.');};}
function addTreatment(caseId,returnToTimeline=false){if(!isAdmin())return;const latest=ticketFor(choose(cases,caseId)).slice().sort((a,b)=>new Date(b.criado_em||0)-new Date(a.criado_em||0))[0];modal('Registrar tratativa','A resposta será vinculada ao ticket Zendesk mais recente.',`<form id="treatmentForm" class="form-grid"><label>Origem<select name="autor_tipo"><option>Amazon</option><option>Seller Pro</option></select></label><div class="detail-box"><small>Ticket relacionado (automático)</small><strong>${latest?ticketLink(latest):'Sem ticket — registre o ticket primeiro'}</strong></div><label class="full">Conteúdo da resposta<textarea name="mensagem" required></textarea></label><div class="form-actions"><button class="primary" ${!latest?'disabled':''}>Registrar tratativa</button></div></form><div id="modalFeedback" class="feedback"></div>`);$('treatmentForm').onsubmit=async e=>{e.preventDefault();if(!latest)return modalAlert('Cadastre um ticket antes de registrar a tratativa.',true);const f=new FormData(e.target);await runSaving(async()=>{const {error}=await db.from('tratativas').insert({chamado_id:caseId,ticket_zendesk_id:latest.id,autor_tipo:f.get('autor_tipo'),mensagem:f.get('mensagem').trim(),responsavel_id:me.id});if(error)throw error},'Tratativa registrada no último ticket.',returnToTimeline?()=>showTreatments(caseId):()=>showCase(caseId),()=>syncHistory(caseId));};}
function addAttachment(caseId){modal('Adicionar documentos','Cole links individuais do Drive, ou vários separados por vírgula.',`<form id="attachmentForm" class="form-grid"><label class="full">Links HTTPS<textarea name="links" required placeholder="https://drive.google.com/file/d/..."></textarea></label><div class="form-actions"><button class="primary">Adicionar links</button></div></form><div id="modalFeedback" class="feedback"></div>`);$('attachmentForm').onsubmit=async e=>{e.preventDefault();const list=unique(new FormData(e.target).get('links').split(/[\n,]+/).map(s=>s.trim()).filter(Boolean));if(!list.length||list.some(l=>!safeUrl(l)))return modalAlert('Informe somente links HTTPS válidos.',true);await runSaving(async()=>{const existing=new Set(attachments.filter(a=>a.chamado_id===caseId).map(a=>a.url_arquivo));const missing=list.filter(link=>!existing.has(link));if(!missing.length)throw Error('Todos os links já estão cadastrados neste ticket.');const payload=missing.map((link,i)=>({chamado_id:caseId,nome_arquivo:`Documento adicional ${i+1}`,url_arquivo:link,origem:'manual',criado_por:me.id}));const {error}=await db.from('anexos_chamados').insert(payload);if(error)throw error},`${list.length} link(s) adicionado(s).`);};}
async function syncHistory(id){
 const owner=me.id;
 try{
  const profile=await activeProfile();
  if(me?.id!==owner)return false;
  if(profile.cargo!=='admin'||profile.precisa_trocar_senha)return reload();
  if(!await mfaAccess())return false;
  const [updated,rows]=await Promise.all([db.from('chamados').select('*').eq('id',id).single(),fetchAll('tratativas','*','criado_em',id)]);
  if(me?.id!==owner||!isAdmin())return false;
  if(updated.error||updated.data?.id!==id)throw Error();
  Object.assign(choose(cases,id),updated.data);
  treatments=rows.concat(treatments.filter(t=>t.chamado_id!==id));sortCases();render();refreshDay();return true
 }catch{return me?.id===owner?reload():false}
}
let saving=false,dirty=false;
async function runSaving(fn,success,afterSave=null,refreshOne=null){
 if(saving)return;
 const owner=me?.id,buttons=[...$('modalContent').querySelectorAll('button:enabled')];
 saving=true;buttons.forEach(b=>b.disabled=true);
 try{
  modalAlert('Salvando…');await fn();if(me?.id!==owner)return;
  closeModal();const ok=await (refreshOne?refreshOne():reload());if(me?.id!==owner)return;
  if(!ok){msg(success+' A atualização falhou. Use Atualizar antes de repetir a operação.',true);return}
  msg(success);if(afterSave&&isAdmin())afterSave()
 }catch(e){if(me?.id===owner)modalAlert(e.message,true)}
 finally{saving=false;buttons.forEach(b=>b.disabled=false)}
}
async function createStore(e){e.preventDefault();const p=choose(people,$('storePerson').value);if(!p)return msg('Selecione uma pessoa existente.',true);const mcid=normMcid($('storeMcid').value),cnpj=digits($('storeCnpj').value);if(!mcid&&cnpj.length!==14)return msg('Sem MCID, preencha um CNPJ com 14 dígitos.',true);if(!mcid&&$('storeAccountStatus').value==='Conta ativa')return msg('Sem MCID, revise a situação da conta.',true);if(mcid&&stores.some(x=>normMcid(x.mcid).toLowerCase()===mcid.toLowerCase()))return msg('Este MCID já está cadastrado; confira a ficha antes de duplicar.',true);if(!mcid&&stores.some(x=>digits(x.cnpj)===cnpj))return msg('CNPJ já cadastrado. Confira a loja existente antes de criar outra.',true);try{const {error}=await db.from('lojas_amazon').insert({seller_id:p.id,mcid:mcid||null,nome_loja:$('storeName').value.trim()||null,cnpj:cnpj||null,email_conta:$('storeEmail').value.trim()||null,situacao_conta:$('storeAccountStatus').value||null});if(error)throw error;e.target.reset();$('storePersonSelected').textContent='Nenhuma pessoa selecionada.';$('storePersonResults').classList.add('hidden');await reload();msg('Loja cadastrada com sucesso.')}catch(err){msg(err.message,true)}}
async function createEmployee(e){e.preventDefault();if(me.cargo!=='admin')return;try{const token=await getToken();const r=await fetch(C.url+'/functions/v1/criar-funcionario',{method:'POST',headers:{'Authorization':'Bearer '+token,'apikey':C.publishableKey,'Content-Type':'application/json'},body:JSON.stringify({nome:$('employeeName').value.trim(),email:$('employeeEmail').value.trim(),cargo:$('employeeRole').value,senha:$('employeePassword').value})});const body=await r.json().catch(()=>({}));if(!r.ok)throw Error(body.erro||'Erro HTTP '+r.status);$('employeeFeedback').textContent='Funcionário criado no ambiente '+C.environment+'.';e.target.reset();await loadEmployees()}catch(err){$('employeeFeedback').textContent='Falha: '+err.message}}

async function callAdmin(action,extra={}){const token=await getToken();const r=await fetch(C.url+'/functions/v1/gerenciar-funcionarios',{method:'POST',headers:{Authorization:'Bearer '+token,apikey:C.publishableKey,'Content-Type':'application/json'},body:JSON.stringify({action,...extra})});const body=await r.json().catch(()=>({}));if(!r.ok)throw Error(body.erro||'Erro HTTP '+r.status);return body}
async function loadEmployees(){if(!isAdmin())return false;const sessionId=me.id,tb=$('employeesTable');try{const data=await callAdmin('listar');if(!isAdmin()||me.id!==sessionId)return false;employees=data.usuarios||[];tb.innerHTML=employees.length?employees.map(u=>`<tr><td>${esc(u.nome)}</td><td>${esc(u.email)}</td><td>${esc(u.cargo==='admin'?'ADM':'Usuário')}</td><td>${u.ativo?'Ativo':'Inativo'}</td><td>${u.precisa_trocar_senha?'Troca pendente':'Definida'}</td><td><button class="button-secondary" data-reset-employee="${esc(u.id)}" ${u.id===me.id?'disabled title="Não é possível redefinir a própria conta"':''}>Resetar senha</button> <button type="button" class="sp-danger" data-delete-employee="${esc(u.id)}" ${u.cargo!=='usuario'||u.id===me.id?'disabled title="Contas administrativas protegidas"':''}>${u.ativo?'Desativar / excluir':'Excluir funcionário'}</button></td></tr>`).join(''):'<tr><td colspan="6">Nenhum funcionário encontrado.</td></tr>';return true}catch(e){if(!isAdmin()||me.id!==sessionId)return false;employees=[];tb.innerHTML=`<tr><td colspan="6">${esc(e.message)}. Publique a Edge Function gerenciar-funcionarios no Supabase de TESTES.</td></tr>`;return false}}
function employeeDeleteDialog(id){
 if(!isAdmin()||refreshBusy)return;
 const u=employees.find(x=>x.id===id);if(!u||u.id===me.id||u.cargo!=='usuario')return;
 const owner=me.id,action=u.ativo?'desativar':'excluir';
 modal(u.ativo?'Desativar acesso do funcionário':'Excluir funcionário definitivamente','Somente administrador',`<div class="sp-delete-warning"><strong>${esc(u.nome)}</strong><p>${esc(u.email)}</p><p>${u.ativo?'O acesso operacional será bloqueado. O histórico permanece intacto. Depois, será possível solicitar a exclusão definitiva se não houver vínculos.':'Esta operação remove a conta de autenticação e seu perfil. Se houver histórico ou vínculos, a exclusão será bloqueada. Não pode ser desfeita.'}</p></div><div class="form-actions"><button id="employeeDeleteBack" class="button-secondary" type="button">Voltar</button><button id="employeeDeleteConfirm" class="sp-danger" type="button">${u.ativo?'Confirmar desativação':'Confirmar exclusão definitiva'}</button></div><div id="modalFeedback" role="status" class="feedback"></div>`);
 const b=$('employeeDeleteConfirm'),back=$('employeeDeleteBack');const valid=()=>isAdmin()&&me.id===owner&&$('employeeDeleteConfirm')===b;
 back.onclick=()=>{if(!b.disabled)closeModal()};
 b.onclick=async()=>{if(!valid()||b.disabled)return;b.disabled=true;back.disabled=true;try{
 const r=await callAdmin(action,{user_id:id,confirmar:true});if(!r.sucesso||!(action==='desativar'?r.desativado:r.excluido))throw Error('Não foi possível confirmar a operação.');
 if(!valid())return;closeModal();$('employeeFeedback').textContent=action==='desativar'?'Acesso desativado. Para excluir definitivamente, use o botão da conta inativa.':'Funcionário excluído com sucesso.';await loadEmployees();
 }catch(err){if(valid()){modalAlert(err.message,true);b.disabled=false;back.disabled=false}}};
}
function resetEmployeeDialog(id){if(me?.cargo!=='admin')return;const u=employees.find(x=>x.id===id);if(!u||id===me.id)return;modal('Redefinir senha temporária',`Funcionário: ${u.nome} · ${u.email}`,`<p>O funcionário deverá trocar a senha no próximo acesso. Informe a senha temporária por um canal privado.</p><form id="resetEmployeeForm" class="form-grid"><label class="full">Nova senha temporária (12 caracteres ou mais)<input name="senha" type="password" minlength="12" maxlength="128" autocomplete="new-password" required></label><div class="form-actions"><button class="primary">Confirmar redefinição</button></div></form><div class="feedback" id="modalFeedback"></div>`);$('resetEmployeeForm').onsubmit=async e=>{e.preventDefault();const button=e.target.querySelector('button');button.disabled=true;try{await callAdmin('resetar',{user_id:id,nova_senha:new FormData(e.target).get('senha')});closeModal();$('employeeFeedback').textContent='Senha temporária redefinida. Informe a nova senha ao funcionário de forma privada.';await loadEmployees()}catch(err){modalAlert(err.message,true);button.disabled=false}}}
function showLoginScreen(message=''){recoveryMode=false;clearMfaChallenge();$('loginForm').classList.remove('hidden');$('forgotPasswordForm').classList.add('hidden');$('recoveryPasswordForm').classList.add('hidden');$('changePasswordForm').classList.add('hidden');$('authShell').classList.remove('hidden');$('appShell').classList.add('hidden');authMsg(message,false)}
function showRecoveryMode(){recoveryMode=true;clearMfaChallenge();$('loginForm').classList.add('hidden');$('forgotPasswordForm').classList.add('hidden');$('changePasswordForm').classList.add('hidden');$('recoveryPasswordForm').classList.remove('hidden');$('authShell').classList.remove('hidden');$('appShell').classList.add('hidden');authMsg('Você acessou o link de recuperação. Defina uma nova senha.',false)}

function clearMfaChallenge(){const f=$('mfaChallengeForm');f.reset();f.classList.add('hidden');$('mfaFactor').replaceChildren()}
async function mfaAccess(){
 try{const st=await mfa.state();if(st.allowed){clearMfaChallenge();return true}
  purgePrivateData();closeModal();me=null;ready=false;for(const id of ['loginForm','forgotPasswordForm','recoveryPasswordForm','changePasswordForm'])$(id).classList.add('hidden');
  clearMfaChallenge();for(const factor of st.factors){const o=document.createElement('option');o.value=factor.id;o.textContent=factor.name;$('mfaFactor').append(o)}
  $('mfaChallengeForm').classList.remove('hidden');$('authShell').classList.remove('hidden');$('appShell').classList.add('hidden');authMsg('Informe o código do autenticador.',false);return false;
 }catch{purgePrivateData();closeModal();me=null;ready=false;showLoginScreen('Não foi possível validar o segundo fator. Entre novamente.');return false}
}
$('mfaChallengeForm').onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector('button.primary');b.disabled=true;try{await mfa.verify($('mfaFactor').value,$('mfaCode').value.trim());clearMfaChallenge();await start()}catch{authMsg('Código inválido ou expirado. Tente novamente.')}finally{$('mfaCode').value='';b.disabled=false}};
$('mfaSettingsButton').onclick=async()=>{if(!me||!ready)return;const owner=me.id;try{
 const st=await mfa.state();if(!me||me.id!==owner||!st.allowed)return;
 if(st.required){modal('Verificação em dois passos','Proteção ativa','<p>Seu autenticador está ativo. Guarde o acesso ao aplicativo. Se perder o dispositivo, contate o responsável pelo sistema pelo canal interno. A remoção de um fator verificado não está disponível nesta versão.</p>');return}
 if(st.pending.length){modal('Cadastro de autenticador pendente','Nenhum fator ativado','<p>Um cadastro anterior não foi concluído. Cancele-o antes de cadastrar um novo autenticador.</p><button id="mfaClearPending" type="button" class="button-secondary">Cancelar cadastro pendente</button><div id="modalFeedback" role="status"></div>');
 $('mfaClearPending').onclick=async()=>{const b=$('mfaClearPending');b.disabled=true;try{for(const id of st.pending)await mfa.cancelPending(id);if(me?.id===owner)closeModal()}catch{modalAlert('Não foi possível cancelar o cadastro pendente.',true);b.disabled=false}};return}
 modal('Ativar verificação em dois passos','Opcional','<p>Use um aplicativo autenticador TOTP. Não compartilhe a chave de configuração e não envie capturas desta tela. A ativação só ocorrerá depois de confirmar um código.</p><button class="primary" type="button" id="mfaBegin">Cadastrar autenticador</button><div id="modalFeedback" role="status"></div>');
 $('mfaBegin').onclick=async()=>{const b=$('mfaBegin');b.disabled=true;try{const en=await mfa.enroll();if(me?.id!==owner||!document.getElementById('mfaBegin'))return;
 modal('Configurar autenticador','Escaneie o QR Code','<p>No aplicativo autenticador, escolha adicionar uma conta por QR Code. Depois, informe o código de seis dígitos exibido no aplicativo. Não compartilhe esta tela.</p><div id="mfaQrPanel" class="mfa-qr-panel hidden"><img id="mfaQrImage" width="240" height="240" alt="QR Code privado de configuração do autenticador" referrerpolicy="no-referrer"></div><details id="mfaManualSetup"><summary>Não consegue escanear? Usar chave manual</summary><p>Adicione uma conta baseada em tempo e use esta chave de configuração:</p><p><code id="mfaSetupSecret"></code></p></details><form id="mfaEnrollForm"><label>Código<input id="mfaEnrollCode" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required></label><button class="primary" type="submit">Confirmar ativação</button><button id="mfaCancel" type="button" class="button-secondary">Cancelar cadastro</button></form><div id="modalFeedback" role="status"></div>');
 $('mfaSetupSecret').textContent=en.secret;en.secret='';const qr=$('mfaQrImage'),panel=$('mfaQrPanel'),manual=$('mfaManualSetup');const fallback=()=>{qr.removeAttribute('src');panel.classList.add('hidden');manual.open=true;};qr.onerror=fallback;if(en.qrCode){panel.classList.remove('hidden');qr.src=en.qrCode}else fallback();en.qrCode='';$('mfaEnrollForm').onsubmit=async e=>{e.preventDefault();const v=e.target.querySelector('button.primary'),c=$('mfaCancel');v.disabled=true;c.disabled=true;try{await mfa.verify(en.id,$('mfaEnrollCode').value.trim());closeModal();msg('Verificação em dois passos ativada.');await start()}catch{if($('mfaEnrollCode'))$('mfaEnrollCode').value='';modalAlert('Código inválido ou expirado. Tente novamente.',true);v.disabled=false;c.disabled=false}};
 $('mfaCancel').onclick=async()=>{const c=$('mfaCancel');c.disabled=true;$('mfaSetupSecret').textContent='';$('mfaQrImage').removeAttribute('src');$('mfaQrPanel').classList.add('hidden');try{await mfa.cancelPending(en.id);closeModal()}catch{modalAlert('Cadastro pendente. Feche a tela e tente cancelar novamente.',true);c.disabled=false}};
 }catch{modalAlert('Não foi possível iniciar o cadastro.',true);b.disabled=false}};
 }catch{msg('Não foi possível consultar a segurança da conta.',true)}};

$('loginForm').onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector('button.primary');b.disabled=true;try{authMsg('Entrando...',false);const {error}=await db.auth.signInWithPassword({email:$('loginEmail').value.trim(),password:$('loginPassword').value});if(error)return authMsg('Não foi possível entrar. Verifique as credenciais.');$('loginPassword').value='';authMsg('');await start()}catch{authMsg('Não foi possível entrar. Tente novamente.')}finally{b.disabled=false}};
$('backToLogin').onclick=async()=>{await db.auth.signOut();me=null;$('changePasswordForm').reset();$('changePasswordForm').classList.add('hidden');$('loginForm').classList.remove('hidden');$('authShell').classList.remove('hidden');$('appShell').classList.add('hidden');authMsg('Você voltou à tela de login.',false)};
$('changePasswordForm').onsubmit=async e=>{e.preventDefault();const pw=$('newPassword').value;if(pw!==$('confirmPassword').value||pw.length<12)return authMsg('As senhas precisam ser iguais e ter pelo menos 12 caracteres.');try{const token=await getToken();const r=await fetch(C.url+'/functions/v1/definir-senha',{method:'POST',headers:{'Authorization':'Bearer '+token,'apikey':C.publishableKey,'Content-Type':'application/json'},body:JSON.stringify({novaSenha:pw})});const j=await r.json().catch(()=>({}));if(!r.ok)throw Error(j.erro||'Erro HTTP '+r.status);$('changePasswordForm').reset();await start()}catch(err){authMsg(err.message)}};
$('logoutButton').onclick=async()=>{await db.auth.signOut();purgePrivateData();me=null;people=[];stores=[];cases=[];tickets=[];treatments=[];attachments=[];formEntries=[];categories=[];employees=[];closeModal();document.querySelectorAll('#dashboardTable,#casesTable,#peopleList,#historyList,#formsTable,#meetingTable,#employeesTable').forEach(n=>n.innerHTML='');$('accountPopup').classList.add('hidden');$('loginForm').classList.remove('hidden');$('changePasswordForm').classList.add('hidden');$('loginForm').reset();$('authShell').classList.remove('hidden');$('appShell').classList.add('hidden')};
$('employeeForm').onsubmit=createEmployee;$('storeForm').onsubmit=createStore;
$('newPerson').onclick=newPerson;$('newCase').onclick=()=>openCaseForm();$('newCaseTop').onclick=()=>openCaseForm();$('closeModal').onclick=requestClose;$('modalLayer').onclick=e=>{if(e.target===$('modalLayer'))requestClose()};

// v0.32: feedback real de atualização. Não indica sucesso após falha.
let refreshBusy=false;
const currentView=()=>document.querySelector('.view:not(.hidden)');
async function refreshUI(task,section,buttonId,quiet=false){
 if(refreshBusy||!me)return false;
 refreshBusy=true;
 const sessionId=me.id, area=section||currentView(), trigger=$(buttonId||'refreshButton');
 const controls=['refreshButton','refreshForms','refreshEmployees','auditRefresh','sp39RunNow','sp39RunNowHealth'].map($).filter(Boolean);
 const old=controls.map(b=>[b,b.disabled,b.innerHTML]);
 const oldInert=area?.inert||false;
 if(area){area.classList.add('sp-refreshing');area.setAttribute('aria-busy','true');area.inert=true;}
 controls.forEach(b=>b.disabled=true);
 if(trigger)trigger.innerHTML='<span class="sp-spin" aria-hidden="true"></span> Atualizando...';
 const status=$('refreshStatus');status.classList.remove('error');status.textContent='Atualizando informações…';
 let ok=false;
 try{ok=(await task())===true;return ok;}
 catch(e){if(me?.id===sessionId)msg('Falha ao atualizar: '+e.message,true);return false;}
 finally{
  if(area){area.classList.remove('sp-refreshing');area.removeAttribute('aria-busy');area.inert=oldInert;}
  old.forEach(([b,d,h])=>{b.disabled=d;b.innerHTML=h});refreshBusy=false;
  if(me?.id===sessionId){status.classList.toggle('error',!ok);status.textContent=ok?(quiet?'Fila sincronizada.':'Atualização concluída com sucesso.'):'Não foi possível concluir a atualização. Consulte o aviso da seção.';}
  else status.textContent='';
 }
}
async function refreshVisible(){
 const view=currentView()?.id;
 if(view==='view-reunioes'&&isAdmin()){const ok=await reload();if(!ok)return false;return await reunioes.open()}
 if(view==='view-relatorios'&&isAdmin())return await relatorios.refresh();
 if(view==='view-automacoes'&&isAdmin())return await automacoes.refresh();
 if(view==='view-operacional'&&isAdmin()){const results=await Promise.all([operacional.refresh(),automacoes.load()]);return results.every(Boolean)}
 if(view==='view-saude'&&isAdmin()){const results=await Promise.all([healthPanel.refresh(),automacoes.load()]);return results.every(Boolean)}
 const ok=await reload();if(!ok)return false;
 if(view==='view-admin'&&isAdmin())return await loadEmployees();
 if(view==='view-auditoria'&&isAdmin())return await loadAudit();
 return true;
}

async function executarAutomacoesAgora(){
 if(!isAdmin())return false;
 const id=me.id;
 const {data,error}=await db.rpc('sp39_atualizar_agora');
 if(me?.id!==id||!isAdmin())return false;
 if(error)throw error;
 if(data?.estado==='ocupado'){msg('Outra atualização está em andamento. Tente novamente em instantes.',true);return false}
 if(!['sucesso','recente'].includes(data?.estado))throw Error('A rotina não foi concluída. Consulte a Saúde do sistema.');
 const ok=await refreshVisible();
 if(me?.id!==id)return false;
 msg(data.estado==='recente'?'Rotina executada há menos de um minuto. Visualização '+(ok?'atualizada.':'não atualizada; use Atualizar.'):'Automações e indicadores recalculados'+(ok?' com sucesso.':'; use Atualizar para recarregar a visualização.'),!ok);
 return ok;
}
for(const id of ['sp39RunNow','sp39RunNowHealth'])$(id).onclick=()=>{if(isAdmin())refreshUI(executarAutomacoesAgora,currentView(),id)};
$('refreshButton').onclick=()=>refreshUI(refreshVisible,currentView(),'refreshButton');$('collapseMenu').onclick=()=>{const closed=document.body.classList.toggle('menu-collapsed');$('collapseMenu').setAttribute('aria-expanded',String(!closed));$('collapseMenu').setAttribute('aria-label',closed?'Expandir menu':'Recolher menu');$('collapseMenu').title=closed?'Expandir menu':'Recolher menu'};$('mobileMenu').onclick=()=>$('sidebar').classList.toggle('open');$('accountButton').onclick=()=>$('accountPopup').classList.toggle('hidden');
$('toggleTheme').onclick=()=>{document.body.classList.toggle('light');localStorage.setItem('sellerpro-v07-theme',document.body.classList.contains('light')?'light':'dark')};if(localStorage.getItem('sellerpro-v07-theme')==='light')document.body.classList.add('light');
const updateDashboard=()=>{dashboardPage=0;renderMetrics();renderCaseTable('dashboardTable','dashboardSearch','dashboardStatus')};$('dashboardSearch').oninput=delay(updateDashboard);$('dashboardStatus').onchange=updateDashboard;$('dashPeriod').onchange=()=>{const kind=$('dashPeriod').value;const custom=kind==='custom';$('dashCustom').classList.toggle('hidden',!custom);if(custom){const {from,to}=activeBounds();$('dashFrom').value=from;$('dashTo').value=to;syncCustomDates();$('dashFrom').focus();return}appliedPeriod={kind,from:'',to:''};updateDashboard()};for(const id of ['dashFrom','dashTo'])$(id).addEventListener('input',syncCustomDates);$('dashCustom').onsubmit=e=>{e.preventDefault();syncCustomDates();if(!$('dashCustom').reportValidity())return;const from=$('dashFrom').value,to=$('dashTo').value;if(!from||!to||from>to)return;appliedPeriod={kind:'custom',from,to};updateDashboard()};$('dashboardPrev').onclick=()=>{dashboardPage--;renderCaseTable('dashboardTable','dashboardSearch','dashboardStatus')};$('dashboardNext').onclick=()=>{dashboardPage++;renderCaseTable('dashboardTable','dashboardSearch','dashboardStatus')};$('caseSearch').oninput=delay(()=>renderCaseTable('casesTable','caseSearch','caseStatusSearch'));$('caseStatusSearch').onchange=()=>renderCaseTable('casesTable','caseSearch','caseStatusSearch');$('peopleSearch').oninput=()=>{peoplePage=0;renderPeople()};$('peopleAll').onclick=()=>{if(!isAdmin())return;peopleAll=!peopleAll;peoplePage=0;$('peopleSearch').value='';$('peopleAll').textContent=peopleAll?'Ocultar lista completa':'Mostrar todas as pessoas e lojas';$('peopleAll').setAttribute('aria-pressed',String(peopleAll));renderPeople()};$('peoplePrev').onclick=()=>{peoplePage--;renderPeople()};$('peopleNext').onclick=()=>{peoplePage++;renderPeople()};document.addEventListener('change',e=>{const el=e.target.closest?.('[data-meeting-toggle]');if(el)changeMeeting(el.dataset.meetingToggle,el.checked)});$('historySearch').oninput=delay(renderHistory);$('formsStatus').onchange=()=>{formsPage=0;renderFormEntries()};$('formsSearch').oninput=()=>{formsPage=0;renderFormEntries()};$('refreshForms').onclick=()=>refreshUI(loadFormEntries,$('view-formularios'),'refreshForms');document.querySelectorAll('[data-form-source]').forEach(btn=>btn.onclick=()=>setFormsSource(btn.dataset.formSource));
let auditPage=0,auditEpoch=0;
const auditNames={sellers:'Pessoas',lojas_amazon:'Lojas',chamados:'Tickets',tickets_zendesk:'Zendesk',tratativas:'Tratativas',anexos_chamados:'Anexos',entradas_forms:'Formulários',usuarios:'Funcionários',categorias_amazon:'Categorias'};
async function loadAudit(){
 if(!isAdmin())return false; const epoch=++auditEpoch, page=auditPage, el=$('auditTable');
 $('auditFeedback').textContent='Carregando registro...';$('auditPrev').disabled=true;$('auditNext').disabled=true;
 try{
  const {data,error}=await db.from('registro_atividades').select('id,ocorrido_em,ator_id,origem,tabela,registro_id,acao,campos,anterior,atual').order('ocorrido_em',{ascending:false}).order('id',{ascending:false}).range(page*50,page*50+50);
  if(epoch!==auditEpoch||!isAdmin())return false;if(error)throw error;
  const rows=data||[]; const actorNames=new Map();const actorIds=unique(rows.map(r=>r.ator_id).filter(Boolean));if(actorIds.length){const users=await db.from('usuarios').select('id,nome').in('id',actorIds);if(epoch!==auditEpoch||!isAdmin())return false;if(!users.error)(users.data||[]).forEach(u=>actorNames.set(u.id,u.nome));} $('auditFeedback').textContent=rows.length?'Registros mais recentes primeiro. Conteúdo pessoal não é copiado para o log.':'Nenhuma atividade registrada nesta página.';
  el.innerHTML=rows.slice(0,50).map(r=>{const actor=r.ator_id?(actorNames.get(r.ator_id)||employees.find(x=>x.id===r.ator_id)?.nome||('Usuário '+String(r.ator_id).slice(0,8))):r.origem==='servico'?'Serviço / automação':'SQL / sistema';const keys=Object.keys({...r.anterior,...r.atual});const changes=keys.map(k=>`${k}: ${r.anterior?.[k]??'—'} → ${r.atual?.[k]??'—'}`).join('; ');return `<tr><td>${when(r.ocorrido_em)}</td><td>${esc(actor)}</td><td>${esc(({INSERT:'Criou',UPDATE:'Alterou',DELETE:'Excluiu'})[r.acao]||r.acao)}</td><td>${esc(auditNames[r.tabela]||r.tabela)}<small class="metric-secondary">${esc(String(r.registro_id||'').slice(0,12))}</small></td><td><div class="summary" title="${esc((r.campos||[]).join(', '))}">${esc((r.campos||[]).join(', '))}</div></td><td><div class="summary" title="${esc(changes)}">${esc(changes||'—')}</div></td></tr>`}).join('')||'<tr><td colspan="6">Nenhuma atividade encontrada.</td></tr>';
  $('auditPageLabel').textContent='Página '+(page+1);$('auditPrev').disabled=page===0;$('auditNext').disabled=rows.length<=50;return true;
 }catch(e){if(epoch===auditEpoch&&isAdmin()){el.innerHTML='';$('auditFeedback').textContent='Não foi possível consultar o registro: '+e.message+'. Confira a migração 021.';}return false}
}
$('auditRefresh').onclick=()=>refreshUI(loadAudit,$('view-auditoria'),'auditRefresh');$('auditPrev').onclick=()=>{if(auditPage>0){auditPage--;loadAudit()}};$('auditNext').onclick=()=>{auditPage++;loadAudit()};
for(const id of ['sp35Conferencia','sp35Administracao'])$(id+'Toggle').onclick=()=>{if(id==='sp35Administracao'&&!isAdmin())return;setNavFolder(id,$(id+'Toggle').getAttribute('aria-expanded')!=='true')};
document.querySelectorAll('button[data-view]').forEach(el=>el.onclick=()=>{if(!refreshBusy)switchView(el.dataset.view)});
document.addEventListener('click',e=>{const form=e.target.closest('[data-open-form]'),c=e.target.closest('[data-open-case]'),s=e.target.closest('[data-open-store]'),p=e.target.closest('[data-open-person]');if(form)showFormEntry(form.dataset.openForm);else if(c)showCase(c.dataset.openCase);else if(s)showStore(s.dataset.openStore);else if(p)showPerson(p.dataset.openPerson)});
// Atualiza a fila enquanto a aba de formulários está aberta. Não cria tickets automaticamente.
setInterval(()=>{if(window.SellerProHorario.emExpediente()&&me&&ready&&!refreshBusy&&!document.hidden&&!$('view-formularios').classList.contains('hidden')&&$('modalLayer').classList.contains('hidden'))refreshUI(loadFormEntries,$('view-formularios'),'refreshForms',true)},window.SellerProHorario.intervalo);
document.querySelectorAll('[data-metric]').forEach(el=>{el.onclick=()=>showMetric(el.dataset.metric);el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();showMetric(el.dataset.metric)}}});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.defaultPrevented)requestClose()});

$('storePersonSearch').addEventListener('input',personSearchResults);
$('storePersonSearch').addEventListener('keydown',e=>{if(e.key==='Escape')$('storePersonResults').classList.add('hidden')});
$('meetingAddByMcid').onclick=searchMeetingCases;
$('meetingMcidSearch').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();searchMeetingCases()}};
$('meetingExport').onclick=exportMeetingTickets;
$('refreshEmployees').onclick=()=>refreshUI(loadEmployees,$('view-admin'),'refreshEmployees');
$('forgotPasswordButton').onclick=()=>{$('loginForm').classList.add('hidden');$('forgotPasswordForm').classList.remove('hidden');$('changePasswordForm').classList.add('hidden');authMsg('Informe seu e-mail para receber as instruções.',false)};
$('forgotPasswordForm').onsubmit=async e=>{e.preventDefault();const email=$('forgotEmail').value.trim().toLowerCase();const button=e.target.querySelector('button.primary');button.disabled=true;try{const redirect=window.location.origin+window.location.pathname+'?recovery=1';await db.auth.resetPasswordForEmail(email,{redirectTo:redirect})}catch(e){/* Mensagem neutra: não confirmar se o endereço existe. */}finally{authMsg('Se o e-mail estiver cadastrado, você receberá instruções para redefinir a senha.',false);button.disabled=false}};
$('recoveryPasswordForm').onsubmit=e=>{e.preventDefault();authMsg('Solicite um novo link de recuperação.',true)};
document.querySelectorAll('[data-back-login]').forEach(btn=>btn.onclick=async()=>{await db.auth.signOut();showLoginScreen('Voltou à tela de login.')});
const {data:authSubscription}=db.auth.onAuthStateChange((event)=>{if(event==='PASSWORD_RECOVERY'){recoveryMode=true;setTimeout(()=>{purgePrivateData();closeModal();me=null;ready=false;showRecoveryMode();$('recoveryPasswordForm').classList.add('hidden');$('forgotPasswordForm').classList.remove('hidden');authMsg('Solicite um novo link de recuperação.',true)},0);}if(event==='TOKEN_REFRESHED'&&ready&&!recoveryMode)setTimeout(()=>{void mfaAccess()},0);if(event==='SIGNED_OUT')setTimeout(()=>{clearMfaChallenge();if(!me&&!ready){showLoginScreen('Sessão encerrada. Entre novamente.');return;}purgePrivateData();closeModal();me=null;ready=false;showLoginScreen('Sessão encerrada. Entre novamente.');},0)});
document.addEventListener('click',e=>{const target=e.target.closest('[data-select-person]'),meetingBtn=e.target.closest('[data-meeting-case]'),employeeBtn=e.target.closest('[data-reset-employee]'),employeeDeleteBtn=e.target.closest('[data-delete-employee]');if(target){const person=choose(people,target.dataset.selectPerson);if(person){$('storePerson').value=person.id;$('storePersonSearch').value=person.nome;$('storePersonSelected').textContent=`Selecionado: ${person.nome}`;$('storePersonResults').classList.add('hidden')}}else if(meetingBtn){addMeetingCase(meetingBtn.dataset.meetingCase)}else if(employeeBtn){resetEmployeeDialog(employeeBtn.dataset.resetEmployee)}else if(employeeDeleteBtn){employeeDeleteDialog(employeeDeleteBtn.dataset.deleteEmployee)}});
$('historyStatus').onchange=renderHistory;
$('formsPrev').onclick=()=>{formsPage=Math.max(0,formsPage-1);renderFormEntries()};$('formsNext').onclick=()=>{formsPage++;renderFormEntries()};
document.addEventListener('click',e=>{const quick=e.target.closest('[data-quick-case]');if(quick){e.preventDefault();changeQuickStatus(quick.dataset.quickCase,quick.dataset.quickStatus)}const history=e.target.closest('[data-treatment-case]');if(history)showTreatments(history.dataset.treatmentCase);if(!e.target.closest('.quick-status'))document.querySelectorAll('.quick-status[open]').forEach(x=>x.open=false)});
document.addEventListener('toggle',e=>{const d=e.target;if(!d.matches?.('.quick-status')||!d.open)return;document.querySelectorAll('.quick-status[open]').forEach(x=>{if(x!==d)x.open=false});const menu=d.querySelector('.quick-status-menu'),r=d.querySelector('summary').getBoundingClientRect();const w=menu.offsetWidth,h=menu.offsetHeight;menu.style.left=Math.max(8,Math.min(r.left,window.innerWidth-w-8))+'px';menu.style.top=Math.max(8,r.bottom+h+8<window.innerHeight?r.bottom+4:r.top-h-4)+'px'},true);
window.addEventListener('resize',()=>document.querySelectorAll('.quick-status[open]').forEach(x=>x.open=false));
window.addEventListener('scroll',()=>document.querySelectorAll('.quick-status[open]').forEach(x=>x.open=false),true);

// v0.32: exclusão administrativa. RLS e FKs são a autorização e proteção finais.
const deletionTargets={
 sellers:{label:'pessoa',list:()=>people,name:x=>x.nome,back:showPerson,deps:[['lojas_amazon','seller_id','Lojas'],['chamados','seller_id','Tickets'],['entradas_forms','seller_id','Formulários']]},
 lojas_amazon:{label:'loja',list:()=>stores,name:x=>x.nome_loja||x.mcid||'Loja sem nome',back:showStore,deps:[['chamados','loja_id','Tickets'],['entradas_forms','loja_id','Formulários']]},
 chamados:{label:'ticket',list:()=>cases,name:x=>x.titulo||publicRef(x),back:showCase,deps:[['tickets_zendesk','chamado_id','Tickets Zendesk'],['tratativas','chamado_id','Tratativas'],['anexos_chamados','chamado_id','Anexos de tickets'],['entradas_forms','chamado_id','Formulários'],['anexos','chamado_id','Anexos antigos'],['atividades','chamado_id','Atividades antigas'],['formularios_recebidos','chamado_id','Formulários antigos'],['historico_chamados','chamado_id','Histórico'],['mensagens','chamado_id','Mensagens antigas']]}
};
let deleting=false;
async function confirmDelete(kind,id){
 if(!isAdmin()||refreshBusy||deleting||!Object.hasOwn(deletionTargets,kind))return;
 const cfg=deletionTargets[kind], item=choose(cfg.list(),id);if(!item)return;
 const sessionId=me.id;
 modal('Excluir '+cfg.label,'Exclusão definitiva · somente administrador',`<div class="sp-delete-warning"><strong>${esc(cfg.name(item))}</strong><p>Esta operação não pode ser desfeita. Nenhum registro vinculado será apagado automaticamente.</p></div><p id="deleteDependencies" class="muted" role="status">Verificando vínculos no banco…</p><div class="form-actions"><button type="button" id="cancelDelete" class="button-secondary">Voltar</button><button type="button" id="confirmDelete" class="sp-danger" disabled>Confirmar exclusão</button></div><div class="feedback" id="modalFeedback" role="status"></div>`);
 const holder=$('deleteDependencies'), button=$('confirmDelete'), cancel=$('cancelDelete');
 const valid=()=>isAdmin()&&me.id===sessionId&&$('confirmDelete')===button;
 cancel.onclick=()=>{if(!deleting)cfg.back(id)};
 try{
  const current=await activeProfile();if(current.id!==sessionId||current.cargo!=='admin'||current.precisa_trocar_senha)throw Error('Acesso administrativo não autorizado.');
  const counts=await Promise.all(cfg.deps.map(async ([table,col,label])=>{const r=await db.from(table).select('id',{count:'exact',head:true}).eq(col,id);if(r.error)throw r.error;if(!Number.isInteger(r.count))throw Error('Não foi possível confirmar os vínculos.');return {label,count:r.count};}));
  if(!valid())return;
  const linked=counts.filter(x=>x.count>0);
  if(linked.length){holder.innerHTML='<strong>Exclusão bloqueada: há registros vinculados.</strong><ul>'+linked.map(x=>`<li>${esc(x.label)}: ${x.count}</li>`).join('')+'</ul><p>Resolva os vínculos antes de excluir. Nenhum dado foi alterado.</p>';return;}
  holder.textContent='Nenhum vínculo identificado. Confirme apenas se tiver certeza.';button.disabled=false;
 }catch(e){if(valid())holder.textContent='Não foi possível verificar os vínculos: '+e.message;return;}
 button.onclick=async()=>{
  if(!valid()||deleting||button.disabled)return;
  deleting=true;button.disabled=true;cancel.disabled=true;button.textContent='Excluindo…';
  try{
   const {data,error}=await db.from(kind).delete().eq('id',id).select('id');
   if(error)throw error;
   if(data?.length!==1||data[0].id!==id)throw Error('Registro não excluído. Pode já ter sido removido ou o acesso ter mudado.');
   if(valid())closeModal();
   // Remoção confirmada pelo servidor; elimina imediatamente a linha do cache.
   if(kind==='sellers')people=people.filter(x=>x.id!==id);else if(kind==='lojas_amazon')stores=stores.filter(x=>x.id!==id);else cases=cases.filter(x=>x.id!==id);
   if(me?.id===sessionId){render();const ok=await refreshUI(refreshVisible,currentView(),'refreshButton');msg(ok?'Registro excluído com sucesso. Operação registrada na auditoria.':'Registro excluído. Não foi possível atualizar toda a visualização; use Atualizar.',!ok);}
  }catch(e){if(valid())modalAlert(e.code==='23503'?'Exclusão bloqueada: existem vínculos no banco. Nenhum outro registro foi apagado.':e.message,true);}
  finally{deleting=false;if(valid()){button.disabled=false;cancel.disabled=false;button.textContent='Confirmar exclusão';}}
 };
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-delete-kind]');if(b)confirmDelete(b.dataset.deleteKind,b.dataset.deleteId)});

const healthPanel=window.SellerProHealth.create({db,$,esc,when,isAdmin,getSession:()=>me?.id,currentView,isRefreshing:()=>refreshBusy,openForms:()=>{setFormsSource('novo');switchView('formularios');},findForm:id=>choose(formEntries,id),reload,showFormEntry,msg,modalAlert});
const operacional=window.SellerProOperacional.create({db,$,esc,when,isAdmin,getSession:()=>me?.id,currentView,switchView,showCase,msg,renderTicketLink:(caseId,id)=>ticketLink(tickets.find(t=>t.chamado_id===caseId&&String(t.ticket_id)===String(id))||{ticket_id:id})});
const automacoes=window.SellerProAutomacoes.create({db,$,esc,when,isAdmin,getSession:()=>me?.id,currentView,switchView,showCase,showStore,showPerson,showFormEntry,closeModal,getCases:()=>cases,msg,operationalFilter:f=>operacional.filterTo(f)});
const relatorios=window.SellerProRelatorios.create({db,$,esc,when,isAdmin,getSession:()=>me?.id,showCase,renderTicketLink:(caseId,id)=>ticketLink(tickets.find(t=>t.chamado_id===caseId&&String(t.ticket_id)===String(id))||{ticket_id:id})});
const reunioes=window.SellerProMeetings.create({db,$,esc,when,isAdmin,getSession:()=>me?.id,currentView,showCase,ticketLink,removeCase:id=>changeMeeting(id,false),syncCompleted:ids=>{for(const c of cases)if(ids.includes(c.id))c.importante_reuniao=false;renderMetrics();renderCaseTable('dashboardTable','dashboardSearch','dashboardStatus');renderCaseTable('casesTable','caseSearch','caseStatusSearch');}});
// Índices em memória, descartados ao sair.
const byStore=new Map(),firstStore=new Map(),byPerson=new Map(),byTicket=new Map(),byHistory=new Map(),terms=new Map(),pages=new Map();
const normalize=x=>String(x??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/#(?=\d)/g,'').trim();
function indexData(){
 for(const m of [byStore,firstStore,byPerson,byTicket,byHistory,terms])m.clear();
 for(const x of stores){byStore.set(x.id,x);if(!firstStore.has(x.seller_id))firstStore.set(x.seller_id,x)}
 for(const p of people)byPerson.set(p.id,p);
 for(const [rows,map] of [[tickets,byTicket],[treatments,byHistory]])for(const x of rows){
  if(!map.has(x.chamado_id))map.set(x.chamado_id,[]);
  map.get(x.chamado_id).push(x);
 }
}
function searchText(c){
 if(!terms.has(c.id)){
  const s=storeFor(c);
  terms.set(c.id,normalize([publicRef(c),c.titulo,titleFor(c),s?.mcid,s?.nome_loja,personFor(c)?.nome,...ticketFor(c).map(t=>t.ticket_id),c.ids_chamados_seller_central].join(' ')));
 }
 return terms.get(c.id)
}
function delay(fn){let timer;return ()=>{clearTimeout(timer);timer=setTimeout(()=>{if(ready&&me)fn()},140)}}
function renderSection(name){
 if(name==='casos')renderCaseTable('casesTable','caseSearch','caseStatusSearch');
 if(name==='pessoas')renderPeople();
 if(name==='tratativas')renderHistory();
 if(name==='formularios')renderFormEntries();
}
function paginate(id,list,key){
 const box=$(id+'Pager'),total=Math.max(1,Math.ceil(list.length/50)),prev=pages.get(id);
 const page=Math.min(total-1,prev?.key===key?prev.page:0);
 pages.set(id,{key,page});
 box.innerHTML='<button class="button-secondary" '+(!page?'disabled':'')+'>Anterior</button><span aria-live="polite">'+list.length+' resultados · Página '+(page+1)+' de '+total+'</span><button class="button-secondary" '+(page+1>=total?'disabled':'')+'>Próxima</button>';
 box.querySelectorAll('button').forEach((btn,i)=>btn.onclick=()=>{
  pages.set(id,{key,page:page+(i?1:-1)});renderSection(id==='historyList'?'tratativas':'casos');$(id).closest('table').scrollIntoView({block:'start'})
 });
 return list.slice(page*50,page*50+50)
}
let clock=0,dayEpoch=0;
function notify(t,error){
 const b=$('notice46');clearTimeout(clock);b.textContent=t;b.classList.toggle('hidden',!t);b.classList.toggle('bad',!!error);
 clock=setTimeout(()=>b.classList.add('hidden'),error?6500:2800)
}
const dayKeys=['due46','check46','old46','forms46','done46','meet46'];
function resetUX(){
 ++dayEpoch;pages.clear();notify('');$('dayTime').textContent='Prioridades da equipe';
 dayKeys.forEach(k=>$(k).textContent='—');
}
function formCount(){$('forms46').textContent=formsError?'—':formEntries.filter(x=>formSource(x)==='novo'&&x.status==='pendente').length}
function resolvedToday(){
 const today=brDay(new Date().toISOString());
 return cases.filter(c=>closedStatus(c.status)&&c.status!=='Desistência'&&c.finalizado_em&&brDay(c.finalizado_em)===today)
}
async function refreshDay(){
 if(!isAdmin()||!ready)return;
 const epoch=++dayEpoch;
 formCount();$('done46').textContent=resolvedToday().length;$('meet46').textContent=cases.filter(meeting).length;
 try{
  const {data,error}=await db.rpc('sp34_painel',{p_filtro:'todos',p_pagina:0,p_busca:'',p_inicio:null,p_fim:null,p_alerta_pagina:0});
  if(epoch!==dayEpoch||!isAdmin())return;
  if(error||data?.ativos==null)throw Error();
  $('due46').textContent=data.cobrancas;$('check46').textContent=data.pendentes;$('old46').textContent=data.antigos;
  $('dayTime').textContent='Equipe · '+new Date().toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo'})+' · Brasília';
 }catch{if(epoch===dayEpoch){dayKeys.slice(0,3).forEach(k=>$(k).textContent='—');$('dayTime').textContent='Indicadores indisponíveis. Use Atualizar.'}}
}
setInterval(()=>{if(!document.hidden&&currentView()?.id==='view-dashboard'&&window.SellerProHorario.emExpediente())refreshDay()},window.SellerProHorario.intervalo);
$('dayPanel').onclick=e=>{
 const k=e.target.closest('[data-day]')?.dataset.day;if(!k||!ready||!isAdmin()||refreshBusy)return;
 if(k==='forms'){setFormsSource('novo');switchView('formularios')}
 else if(k==='meet')switchView('reunioes');
 else if(k==='done')showMetric('todayDone');
 else{switchView('operacional');operacional.filterTo(k)}
};
$('resetFilters').onclick=()=>{
 $('dashboardStatus').value=$('dashboardSearch').value='';$('dashPeriod').value='all';$('dashPeriod').onchange()
};
window.addEventListener('beforeunload',e=>{if(dirty&&me){e.preventDefault();e.returnValue=''}});
function requestClose(){
 if(saving||deleting)return;
 if(!dirty||window.confirm('Descartar as alterações ainda não salvas?'))closeModal();
}
for(const type of ['input','change'])$('modalContent').addEventListener(type,e=>{
 if(e.target.closest('form')&&!e.target.closest('#mfaEnrollForm'))dirty=true
});
function drawer(c,history,docs){
 const box=$('modalContent'),panel=box.closest('.modal');
 $('modalLayer').classList.add('drawer');panel.scrollTop=0;
 const timeline=$('addTreatmentButton').parentElement;
 timeline.classList.add('timeline');
 const events=history.map(t=>({date:t.criado_em,by:t.autor_tipo,text:t.mensagem,links:docs.filter(a=>a.tratativa_id===t.id)}));
 events.push({date:c.criado_em,by:'Abertura',text:c.titulo});
 if(c.finalizado_em&&closedStatus(c.status))events.push({date:c.finalizado_em,by:statusLabel(c.status),text:'Encerramento'});
 for(const t of ticketFor(c))events.push({date:t.criado_em,by:'Zendesk',text:'#'+t.ticket_id+' '+(t.motivo_vinculo||'')});
 for(const a of docs)if(!a.tratativa_id)events.push({date:a.criado_em,by:'Documento',links:[a]});
 timeline.innerHTML='<h3>Linha do tempo</h3>'+events.sort((a,b)=>new Date(b.date||0)-new Date(a.date||0)).map(x=>'<article class="'+(x.by==='Amazon'?'amazon46':x.by==='Seller Pro'?'team46':'')+'"><b>'+esc(x.by)+'</b> · <small>'+when(x.date)+'</small><p>'+esc(x.text)+'</p>'+(x.links||[]).map(fileLink).join('')+'</article>').join('');
 let shown=0;
 const articles=[...timeline.querySelectorAll('article')];
 if(articles.length>30){
  const more=document.createElement('button');more.className='button-secondary';more.textContent='Ver mais registros';
  more.onclick=()=>{shown+=30;articles.forEach((a,i)=>a.hidden=i>=shown);more.hidden=shown>=articles.length};
  timeline.append(more);more.click()
 }
 const links=box.querySelectorAll('.subsection:not(.sp34-case)');
 const nav=document.createElement('nav');nav.className='bar46';
 for(const [name,node] of [['Resumo',box.firstElementChild],['Tickets',links[1]],['Linha do tempo',timeline],['Documentos',$('addAttachmentButton').parentElement],['Atividades',$('sp34CaseDetails')]]){
  if(!node)continue;const b=document.createElement('button');b.textContent=name;b.className='button-secondary';b.onclick=()=>node.scrollIntoView({block:'start'});nav.append(b)
 }
 box.prepend(nav);
 const actions=document.createElement('div');actions.className='bar46 bottom46';
 actions.innerHTML='<button class="primary" id="addTreatmentButton">Registrar tratativa</button>'+statusControl(c)+meetingControl(c)+'<span>Reunião</span>';
 actions.append($('editCaseButton'));box.append(actions);
 $('closeModal').focus({preventScroll:true})
}
function findAll(){
 if(!ready||!isAdmin()||refreshBusy||!$('modalLayer').classList.contains('hidden'))return;
 modal('Busca global','Pessoas, lojas e tickets','<input id="query46" aria-label="Pesquisar" placeholder="Nome, MCID, #ticket ou resumo"><div id="hits46" aria-live="polite"></div>');
 const input=$('query46'),out=$('hits46');input.focus();
 input.oninput=delay(()=>{
  if(!isAdmin()||!out.isConnected)return;
  const q=normalize(input.value);if(!q){out.textContent='';return}
  function group(label,items,type,title){
   return items.length?'<h3>'+label+' · '+items.length+'</h3>'+items.slice(0,12).map(x=>'<button class="button-secondary" data-open-'+type+'="'+esc(x.id)+'">'+esc(title(x))+'</button>').join('')+(items.length>12?'<small>Exibindo 12. Refine a busca.</small>':''):''
  }
  out.innerHTML=group('Tickets',filteredCases(q,''),'case',c=>(ticketFor(c).map(t=>'#'+t.ticket_id).join(' ')||publicRef(c))+' · '+titleFor(c))+
  group('Lojas',stores.filter(s=>normalize([s.mcid,s.nome_loja].join(' ')).includes(q)),'store',s=>[s.mcid,s.nome_loja].join(' · '))+
  group('Pessoas',people.filter(p=>normalize(p.nome).includes(q)),'person',p=>p.nome)||'Nenhum resultado'
 })
}
$('findAll').onclick=findAll;
document.addEventListener('keydown',e=>{
 if(!ready||!isAdmin()||refreshBusy||saving||e.repeat||e.isComposing)return;
 const key=e.key.toLowerCase(),open=!$('modalLayer').classList.contains('hidden');
 if(e.ctrlKey&&key==='k'&&!open){e.preventDefault();findAll()}
 if(e.altKey&&key==='n'&&!open){e.preventDefault();openCaseForm()}
 if(e.altKey&&key==='t'&&open&&$('addTreatmentButton')){e.preventDefault();$('addTreatmentButton').click()}
 if(e.ctrlKey&&key==='enter'&&open){
  const form=e.target.closest('#treatmentForm,#ticketForm,#attachmentForm,#editCaseForm,#newPersonForm,#editPersonForm,#editStoreForm');
  if(form&&form.querySelector('button.primary:enabled')){e.preventDefault();form.requestSubmit()}
 }
});

start();
})();
