// v0.33 — telemetria de melhor esforço. Sem corpo, senha, e-mail, token ou mensagens livres.
import { createClient } from 'npm:@supabase/supabase-js@2.119.0';
type Source='receber-formulario'|'gerenciar-funcionarios'|'criar-funcionario'|'definir-senha'|'apps_script';
type Mark=(source?:Source)=>void;
type Handler=(req:Request, verified:Mark)=>Promise<Response>;
async function writeEvent(event:Record<string,unknown>):Promise<boolean>{
 try{
  const url=Deno.env.get('SUPABASE_URL')||'';
  let key='';try{key=JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')||'{}')?.default||'';}catch{}
  key ||= Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'';
  if(!url||!key)return false;
  const admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const {error}=await admin.from('eventos_sistema').insert(event).abortSignal(AbortSignal.timeout(1500));
  if(error){console.warn('SP33: falha de telemetria',error.code);return false;}
  return true;
 }catch{console.warn('SP33: telemetria indisponível');return false;}
}
export function withMonitor(origin:Source,handler:Handler){
 return async(req:Request):Promise<Response>=>{
  const start=performance.now(),correlation=crypto.randomUUID();
  let verified=false,source:Source=origin;
  const mark:Mark=(override)=>{verified=true;if(override==='apps_script'&&origin==='receber-formulario')source=override;};
  let response:Response;
  try{response=await handler(req,mark);}catch(e){console.error('SP33: erro não tratado',origin,correlation);if(verified)await writeEvent({origem:source,operacao:source==='receber-formulario'?'recebimento':'solicitacao',nivel:'erro',codigo:'SYS_001',http_status:500,correlacao:correlation,duracao_ms:Math.min(3600000,Math.round(performance.now()-start))});throw e;}
  if(req.method!=='POST')return response;
  if(!verified){if(response.status>=400)console.info('SP33: requisição não verificada',origin,response.status,correlation);return response;}
  try{
   const status=response.status, ok=status>=200&&status<300, forms=source==='receber-formulario', ping=source==='apps_script';
   let inserted:number|null=null,existing:number|null=null;
   if(forms){
    try{const b=await response.clone().json();if(Number.isInteger(b.inseridos)&&b.inseridos>=0&&b.inseridos<=25)inserted=b.inseridos;if(Number.isInteger(b.existentes)&&b.existentes>=0&&b.existentes<=25)existing=b.existentes;}catch{}
   }
   const duplicate=forms&&ok&&inserted===0&&(existing||0)>0;
   const code=ping?(ok?'PING_OK':'SYS_001'):forms?(duplicate?'FORM_003':ok?'FORM_OK':status===409?'FORM_004':status>=500?'FORM_005':'FORM_001'):(ok?'AUTH_OK':status>=500?'SYS_001':'AUTH_001');
   const written=await writeEvent({origem:source,operacao:ping?'heartbeat':forms?'recebimento':'solicitacao',nivel:duplicate?'informacao':ok?'sucesso':status>=500?'erro':'alerta',codigo:code,http_status:status,duracao_ms:Math.min(3600000,Math.round(performance.now()-start)),inseridos:inserted,existentes:existing,correlacao:correlation});
   if(ping&&!written)return new Response(JSON.stringify({ok:false,error:'Monitoramento indisponível'}),{status:503,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
  }catch{console.warn('SP33: erro de instrumentação',origin,correlation);if(source==='apps_script')return new Response(JSON.stringify({ok:false}),{status:503,headers:{'Content-Type':'application/json'}});}
  return response;
 };
}
