'use strict';
// Verificação local preventiva; não imprime valores, linhas ou nomes de arquivos.
function inspect(path,source){
 const found=new Set();
 if(/(?:^|\/)\.env(?:\.|$)/i.test(path)&&!/(?:^|\/)\.env\.example$/i.test(path))found.add("arquivo de ambiente");
 if(/(?:^|\/)(?:backups?|private-data|exports?-private)(?:\/|$)|\.(?:xlsx?|xlsm|xlsb|ods|csv|tsv|dump|backup|bak|sql\.gz|zip|7z|tar\.gz|pem|pfx|p12|key|sqlite3?|db)$/i.test(path)||/(?:^|\/)\.pgpass$/i.test(path))found.add("arquivo privado ou exportacao");
 const rules=[
 ["chave secreta Supabase",/sb_secret_[A-Za-z0-9_-]{16,}/],
 ["token GitHub",/(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})/],
 ["chave privada",/-----BEGIN (?:RSA |EC |OPENSSH |DSA |ENCRYPTED )?PRIVATE KEY-----/],
 ["chave Google",/AIza[A-Za-z0-9_-]{35}/],
 ["chave AWS",/\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/],
 ["credencial de banco",/postgres(?:ql)?:\/\/[^:\s/]+:[^@\s/]+@/i],
 ["segredo literal",/(?:FORMS_WEBHOOK_SECRET|SUPABASE_SERVICE_ROLE_KEY|secretKey|service[_-]?role[_-]?key|password)\s*[:=]\s*["'][^"'\s]{16,}["']/i],
 ["documento pessoal formatado",/\b(?:\d{3}\.\d{3}\.\d{3}-\d{2}|\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2})\b/]
 ];
 for(const [name,re] of rules)if(re.test(source))found.add(name);
 for(const m of source.matchAll(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g)){
  let role="unknown";try{const abc="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";let n=0,b=0,s="";for(const c of m[0].split(".")[1]){n=(n<<6)|abc.indexOf(c);b+=6;if(b>=8){b-=8;s+=String.fromCharCode((n>>b)&255)}}role=JSON.parse(s).role||"unknown"}catch{}
  if(role!=="anon")found.add("JWT nao publico");
 }
 for(const m of source.matchAll(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi)){
  const e=m[0].toLowerCase();
  if(/@(?:example\.com|example\.org|example\.net|example\.test|test\.local|teste\.local|users\.noreply\.github\.com)$/.test(e))continue;
  if(["seuemail@empresa.com","nome@empresa.com"].includes(e))continue;
  // Exceção restrita aos dois roteiros de dados fictícios, domínio reservado .invalid.
  if(["deploy/v040-sec/dev-dados-ficticios.sql","deploy/v040-sec/dev-fluxos-sinteticos-rollback.sql"].includes(path)&&e.endsWith("@example.invalid"))continue;
  found.add("email a revisar");
 }
 return [...found];
}
function selfTest(){
 const assert=(ok,name)=>{if(!ok)throw Error("Falha: "+name)};
 const pub="sb_"+"publishable_"+"x".repeat(32),sec="sb_"+"secret_"+"x".repeat(32);
 const jwt=(role)=>{const abc="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";let s="",n=0,b=0;for(const c of JSON.stringify({role})){n=(n<<8)|c.charCodeAt(0);b+=8;while(b>=6){b-=6;s+=abc[(n>>b)&63]}}if(b)s+=abc[(n<<(6-b))&63];return "eyJhbGciOiJIUzI1NiJ9."+s+".syntheticsignature"};
 assert(inspect("js/config.js",pub).length===0,"public key");
 assert(inspect("js/config.js",sec).includes("chave secreta Supabase"),"secret key");
 assert(inspect("js/config.js",jwt("anon")).length===0,"anon JWT");
 assert(inspect("js/config.js",jwt("service_role")).includes("JWT nao publico"),"service role JWT");
 assert(inspect(".env","").length>0,"env");
 assert(inspect(".env.example","").length===0,"env example");
 assert(inspect("historico.xlsx","").length>0,"spreadsheet");
 assert(inspect("schema.sql","create table sample(id int);").length===0,"schema");
 assert(inspect("arquivo.txt","pessoa@"+"mail.invalid").includes("email a revisar"),"email");
 assert(inspect("arquivo.txt","pessoa@"+"example.com").length===0,"synthetic email");
 assert(inspect("arquivo.txt","123"+".456"+".789"+"-00").includes("documento pessoal formatado"),"document");
 assert(inspect("arquivo.txt",["postgresql","://","user",":","fake","@localhost/db"].join("")).includes("credencial de banco"),"connection");
 assert(inspect("deploy/v040-sec/dev-dados-ficticios.sql","teste@"+"example.invalid").length===0,"fixture email");
 assert(inspect("js/app.js","teste@"+"example.invalid").includes("email a revisar"),"no fixture bypass in frontend");
 return 14;
}
module.exports=Object.freeze({inspect});
if(require.main===module){
const {execFileSync}=require('node:child_process');
const args=process.argv.slice(2);
if(args.includes('--self-test')){console.log('Testes sintéticos aprovados: '+selfTest());process.exit(0);}
if(args.some(x=>!['--history','--staged'].includes(x))){console.error('Uso: node scripts/check-private-data.cjs [--staged|--history|--self-test]');process.exit(2);}
function git(a){return execFileSync('git',a,{maxBuffer:64*1024*1024,stdio:['ignore','pipe','pipe']});}
const counts=new Map(),seen=new Set();let scanned=0,skipped=0,flagged=0,reviewedHistoricalFixtures=0;
// Blobs históricos examinados individualmente: somente exemplo de conexão fictícia do próprio teste.
const reviewedFixtureBlobs=new Set(['ecd34da88947089c127367c8cdd4de54a54fff14','a90dc7ce0bb140107d1c7cc73db04f483212fdb4']);
function inspectBlob(oid,path){
 const key=oid+'\0'+path;if(seen.has(key))return;seen.add(key);
 const buf=git(['cat-file','blob',oid]);
 const binary=buf.includes(0)||/\.(png|jpe?g|gif|webp|ico|woff2?)$/i.test(path);
 const hits=inspect(path,binary?'':buf.toString('utf8'));
 if(binary)skipped++;else scanned++;
 if(args.includes('--history')&&path==='scripts/check-private-data.cjs'&&reviewedFixtureBlobs.has(oid)&&hits.length===1&&hits[0]==='credencial de banco'){reviewedHistoricalFixtures++;return;}
 // Exceção histórica exata: teste de Apps Script com valor fictício repetido, sem credencial real.
 if(args.includes('--history')&&path==='tests/forms-appscript-v041.cjs'&&oid==='026b6a91cf3320b54789450118308ccc373cfff5'&&hits.length===1&&hits[0]==='segredo literal'){reviewedHistoricalFixtures++;return;}
 if(hits.length){flagged++;for(const h of hits)counts.set(h,(counts.get(h)||0)+1);}
}
try{
 if(args.includes('--history')){
  const commits=git(['rev-list','--all','HEAD']).toString('utf8').trim().split(/\s+/).filter(Boolean);
  for(const rev of commits){for(const entry of git(['ls-tree','-r','-z',rev]).toString('utf8').split('\0')){if(!entry)continue;const m=/^(\d+) blob ([0-9a-f]+)\t([\s\S]+)$/.exec(entry);if(m)inspectBlob(m[2],m[3]);}}
  console.log('Commits alcançáveis examinados: '+commits.length);
 }else{
  for(const entry of git(['ls-files','--stage','-z']).toString('utf8').split('\0')){if(!entry)continue;const m=/^(\d+) ([0-9a-f]+) (\d+)\t([\s\S]+)$/.exec(entry);if(m){if(m[3]!=='0')throw Error('Index com conflito');if(m[1]!=='160000')inspectBlob(m[2],m[4]);}}
 }
 console.log(JSON.stringify({textos:scanned,binariosNaoInspecionados:skipped,arquivosSinalizados:flagged,fixturesHistoricasRevisadas:reviewedHistoricalFixtures,categorias:Object.fromEntries(counts)},null,2));
 process.exitCode=flagged?1:0;
}catch{console.error('Verificacao incompleta: falha de leitura Git. Nao publique ate revisar.');process.exitCode=2;}

}
