import { withMonitor } from './monitor.ts';
import { pinnedTargets, isSyntheticBatch } from './shadow-contract.mjs';
// Seller Pro — Google Forms / Google Sheets -> fila entradas_forms (Supabase de TESTES).
// Webhook privado protegido por FORMS_WEBHOOK_SECRET.
// NÃO criar casos, sellers ou tickets automaticamente.
// Deploy: Edge Functions > receber-formulario; verify_jwt = false SOMENTE nesta função.
import { createClient } from 'npm:@supabase/supabase-js@2.119.0';

type Answers = Record<string, unknown>;
type FormEntry = {
  origem_id?: unknown;
  chave_origem?: unknown; // compatibilidade com scripts anteriores
  enviado_em?: unknown;
  respostas?: unknown;
};

const HISTORICO_SHEET_ID = Deno.env.get('FORMS_HISTORICO_SHEET_ID') || '';
const NOVO_SHEET_ID = Deno.env.get('FORMS_NOVO_SHEET_ID') || '';

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });

const clean = (x: unknown) => {
  if (Array.isArray(x)) return x.map(clean).filter(Boolean).join('; ');
  if (x === null || x === undefined) return '';
  return String(x).trim();
};
const normalize = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

function answer(respostas: Answers, prefixes: string[]): string {
  const entries = Object.entries(respostas).map(([name, val]) => [normalize(name), clean(val)] as const);
  for (const prefix of prefixes) {
    const pref = normalize(prefix);
    const exact = entries.find(([key, val]) => key === pref && val);
    if (exact) return exact[1];
    const match = entries.find(([key, val]) => key.startsWith(pref) && val);
    if (match) return match[1];
  }
  return '';
}

async function equalSecret(provided: string, expected: string): Promise<boolean> {
  if (!provided || !expected) return false;
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(provided)),
    crypto.subtle.digest('SHA-256', enc.encode(expected)),
  ]);
  const aa = new Uint8Array(a), bb = new Uint8Array(b);
  let difference = 0;
  for (let i = 0; i < aa.length; i++) difference |= aa[i] ^ bb[i];
  return difference === 0;
}

async function prepare(data: FormEntry, allowed: Set<string>) {
  const source = clean(data?.origem_id || data?.chave_origem);
  // chave estável: gsheet:ID_DA_PLANILHA:ID_DA_ABA:LINHA
  const match = /^gsheet:([A-Za-z0-9_-]{12,}):([0-9]+):([1-9][0-9]*|h[0-9a-f]{64})$/.exec(source);
  if (!match) throw Error('Chave de origem inválida');
  if (![HISTORICO_SHEET_ID, NOVO_SHEET_ID].includes(match[1]))
    throw Error('Planilha não cadastrada na Central Seller Pro');
  if (!allowed.has(match[1])) throw Error('Planilha não autorizada');
  const origemTipo = match[1] === HISTORICO_SHEET_ID ? 'historico' : 'novo';
  const raw = data?.respostas;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('Respostas inválidas');
  const fields = raw as Answers;
  if (Object.keys(fields).length > 80) throw Error('Número excessivo de campos');
  const respostas: Record<string, string> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (!key || key.length > 350) throw Error('Nome de campo inválido');
    const val = clean(value);
    if (val.length > 16000) throw Error('Campo muito longo');
    respostas[key] = val;
  }
  const nome = answer(respostas, ['Nome Completo', 'Seu nome inteiro', 'Nome completo']);
  const mcid = answer(respostas, ['MCID', 'Codigo do vendedor']);
  const resumo = answer(respostas, ['Descricao do Caso', 'Resumo do caso', 'Descricao do chamado', 'Assunto']);
  const sentAt = clean(data.enviado_em);
  const sentDate = sentAt && !Number.isNaN(Date.parse(sentAt)) ? new Date(sentAt) : null;
  const safeDate = sentDate && sentDate.getTime() > Date.UTC(2000, 0, 1)
    && sentDate.getTime() < Date.now() + 24 * 60 * 60 * 1000 ? sentDate.toISOString() : null;
  if (origemTipo === 'novo' && !safeDate) throw Error('Data original obrigatória');
  if (origemTipo === 'historico' && !/^[0-9]+$/.test(match[3])) throw Error('Identificador histórico inválido');
  const prefix = 'gsheet:' + match[1] + ':' + match[2] + ':';
  const hash = origemTipo === 'novo' ? Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(prefix + safeDate)))).map(x=>x.toString(16).padStart(2,'0')).join('') : '';
  return {
    origem_id: origemTipo === 'novo' ? prefix + 'h' + hash : source,
    origem_tipo: origemTipo,
    status: origemTipo === 'historico' ? 'arquivado' : 'pendente',
    resposta_em: safeDate,
    nome: nome.slice(0, 400) || null,
    mcid: mcid.slice(0, 150) || null,
    resumo: resumo.slice(0, 4000) || null,
    respostas,
    // origem_tipo e status são atribuídos pelo servidor, nunca pelo navegador/Apps Script.
  };
}

Deno.serve(withMonitor('receber-formulario',async (req,markVerified) => {
  if (req.method !== 'POST') return json({ error: 'Método não permitido' }, 405);
  // DEV: manter entrada desabilitada até autorização e configuração de fontes exclusivamente sintéticas.
  if (Deno.env.get('SUPABASE_URL') !== 'https://sshhyqywxwpijsosxdvz.supabase.co' || Deno.env.get('SELLERPRO_DEV_FORMS_ENABLED') !== 'SIM') return json({ error: 'Recebimento DEV desabilitado' }, 503);
  const secret = Deno.env.get('FORMS_WEBHOOK_SECRET') || '';
  const supplied = req.headers.get('x-forms-webhook-secret') || '';
  if (secret.length < 32 || !(await equalSecret(supplied, secret)))
    return json({ error: 'Não autorizado' }, 401);
  markVerified();
  const url = Deno.env.get('SUPABASE_URL') || '';
  const keys = Deno.env.get('SUPABASE_SECRET_KEYS') || '{}';
  let serviceKey = '';
  try { serviceKey = JSON.parse(keys)?.default || ''; } catch { /* fall through */ }
  serviceKey ||= Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (!url || !serviceKey) return json({ error: 'Servidor não configurado' }, 503);
  const env = Deno.env.get('SELLERPRO_ENVIRONMENT') || '';
  const expected = env === 'TESTES' ? 'https://sshhyqywxwpijsosxdvz.supabase.co' : env === 'PRODUCAO' ? 'https://qpczaqrnxjncetotuhwl.supabase.co' : '';
  const ids = [HISTORICO_SHEET_ID,NOVO_SHEET_ID];
  const allow = new Set((Deno.env.get('FORMS_ALLOWED_SPREADSHEETS')||'').split(',').map(s=>s.trim()).filter(Boolean));
  if (!expected || url !== expected || Deno.env.get('SELLERPRO_DEPLOYMENT_ENABLED') !== 'SIM' ||
      Deno.env.get('FORMS_SOURCE_CLASS') !== (env==='TESTES'?'SYNTHETIC':'REAL') ||
      ids[0]===ids[1] || ids.some(x=>!(/^[A-Za-z0-9_-]{12,}$/).test(x)||!allow.has(x)) || allow.size!==2)
    return json({error:'Configuração de origem incompatível'},503);
  if(env==='TESTES'){
    const denied=new Set(["0aebb80796200132faf55feb7e652e5daaa062562e6dcda3545b365e591b8b38","89bff6df389ea5361b4c469be8a5e998af2db7a4435c334fdf151e82bc08aaeb","0bf5b1c133c9ec4aab9020d582c2fe86c77885a702a96622dc7bd20629a33ada"]);
    const digests=await Promise.all(ids.map(async id=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(id)))).map(b=>b.toString(16).padStart(2,'0')).join('')));
    if(digests.some(x=>denied.has(x)))return json({error:'Origem incompatível com o ambiente'},503);
  }
  if (!(await pinnedTargets(HISTORICO_SHEET_ID,NOVO_SHEET_ID))) return json({error:'Destino de espelhamento incompatível'},503);
  const length = Number(req.headers.get('content-length') || 0);
  if (length > 256000) return json({ error: 'Requisição muito grande' }, 413);
  let body = '';
  try { body = await req.text(); } catch { return json({ error: 'Falha na leitura' }, 400); }
  if (body.length > 256000) return json({ error: 'Requisição muito grande' }, 413);
  let input: unknown;
  try { input = JSON.parse(body); } catch { return json({ error: 'JSON inválido' }, 400); }
  if (!input || typeof input !== 'object' || Array.isArray(input))
    return json({ error: 'Payload inválido' }, 400);
  // Heartbeat opcional, autenticado pelo mesmo segredo, sem inserir respostas.
  const ping = input as { tipo?: unknown; origem_planilha?: unknown };
  if(ping.tipo==='heartbeat'){
    const allowed = new Set((Deno.env.get('FORMS_ALLOWED_SPREADSHEETS')||'').split(',').map(s=>s.trim()).filter(Boolean));
    if(ping.origem_planilha!==NOVO_SHEET_ID||!allowed.has(NOVO_SHEET_ID))return json({error:'Origem não autorizada'},403);
    markVerified('apps_script');
    return json({ok:true,tipo:'heartbeat',versao:'0.33'});
  }
  // Nenhum texto livre ou dado real deve chegar ao cliente Supabase.
  if (!isSyntheticBatch(input,HISTORICO_SHEET_ID,NOVO_SHEET_ID)) return json({error:'Contrato sintetico invalido'},422);
  const record = input as { entradas?: unknown } & FormEntry;
  const batch = Array.isArray(record.entradas) ? record.entradas : [record];
  if (!batch.length || batch.length > 25) return json({ error: 'Use de 1 a 25 registros por envio' }, 400);
  const allowed = new Set((Deno.env.get('FORMS_ALLOWED_SPREADSHEETS') || '')
    .split(',').map(s => s.trim()).filter(Boolean));
  let prepared;
  try { prepared = await Promise.all(batch.map(x => prepare(x as FormEntry, allowed))); }
  catch (err) { return json({ error: (err as Error).message }, 422); }
  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  let inseridos = 0, existentes = 0;
  // Compare business answers, ignoring only the timestamp display field.
  const comparable = (value: Record<string, unknown>) => JSON.stringify(Object.entries(value || {}).filter(([k])=>!['carimbo de data hora','carimbo de data e hora','timestamp'].includes(normalize(k))).map(([k,v])=>[k.trim(),clean(v)]).filter(([,v])=>v!=='').sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0));
  for (const entry of prepared) {
    const lookup = async () => {
      let query = admin.from('entradas_forms').select('origem_id,resposta_em,respostas');
      if (entry.origem_tipo === 'novo') {
        const prefix = entry.origem_id.slice(0,entry.origem_id.lastIndexOf(':')+1);
        query = query.eq('origem_tipo','novo').eq('resposta_em',entry.resposta_em).like('origem_id',prefix+'%');
      } else query = query.eq('origem_id',entry.origem_id);
      return await query.limit(2);
    };
    let result = await lookup();
    if (result.error) return json({error:'Falha na consulta de identidade',inseridos,existentes},500);
    if (!result.data.length) {
      const inserted = await admin.from('entradas_forms').insert(entry);
      if (!inserted.error) { inseridos++; continue; }
      if (inserted.error.code !== '23505') {
        console.error('Falha ao registrar Forms',inserted.error.code);
        return json({error:'Falha ao registrar formulário',inseridos,existentes},500);
      }
      result = await lookup();
      if (result.error) return json({error:'Falha na confirmação',inseridos,existentes},500);
    }
    if (result.data.length !== 1 || comparable(result.data[0].respostas)!==comparable(entry.respostas)) {
      return json({error:'Conflito de identidade ou conteúdo; revisão manual necessária',inseridos,existentes},409);
    }
    existentes++;
  }
  return json({ok:true,aceitos:inseridos+existentes,inseridos,existentes,status:'enviado_à_fila',sem_abertura_automatica:true,versao:'0.32'});
}));
