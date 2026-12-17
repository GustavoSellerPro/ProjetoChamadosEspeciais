// Produção, com origem legada temporariamente preservada. Origin é defesa complementar, não autenticação.
const origins = new Set(['https://sellerpro-chamados-prod.pages.dev','https://gustavosellerpro.github.io']);
export function corsHeaders(origin) {
 if(typeof origin!=='string'||!origins.has(origin))return null;
 return {'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin','Cache-Control':'no-store','Content-Type':'application/json; charset=utf-8'};
}
export function rejectOrigin(){return new Response(JSON.stringify({erro:'Origem não autorizada'}),{status:403,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Vary':'Origin'}});}
