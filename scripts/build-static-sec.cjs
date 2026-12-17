'use strict';
// Gera exclusivamente artefato estático; não publica, não acessa banco ou rede.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {inspect}=require('./check-private-data.cjs');
function preparePublicConfig(raw,validate){
 const fields=['url','publishableKey','environment','siteOrigin','peerOrigin','sitePath','deploymentEnabled','productionEnabled','mfaEnabled','allowLocalhost'];
 const c=typeof raw==='string'?JSON.parse(raw):raw;
 if(!c||typeof c!=='object'||Array.isArray(c)||Object.keys(c).some(k=>!fields.includes(k))||fields.some(k=>!Object.prototype.hasOwnProperty.call(c,k)))throw Error('Configuração pública incompleta ou campo inesperado.');
 if(c.sitePath!=='/'||c.allowLocalhost!==false||!validate(c,{origin:c.siteOrigin,pathname:'/'},c.environment))throw Error('Configuração de publicação incompatível.');
 return Object.fromEntries(fields.map(k=>[k,c[k]]));
}
function rewriteHtml(s,mode){
 const replace=(a,b)=>{if(s.split(a).length!==2)throw Error('Template inesperado.');s=s.replace(a,b)};
 replace('<meta name="sellerpro-environment" content="TESTES">','<meta name="sellerpro-environment" content="'+mode+'">');
 replace('<title>Seller Pro · Central de Chamados [TESTES]</title>','<title>Seller Pro · Central de Chamados ['+mode+']</title>');
 replace('AMBIENTE DE TESTES · v0.38 · Homologação · Não utilizar para atendimento real',mode==='TESTES'?'AMBIENTE DE TESTES · v0.46 · Somente dados fictícios':'AMBIENTE DE PRODUÇÃO · v0.40-SEC');
 replace('Ambiente de desenvolvimento v0.38',mode==='TESTES'?'Homologação v0.46':'Central de Chamados v0.40-SEC');
 return s;
}
function renderHeaders(template,cfg){
 const allowed=['https://sshhyqywxwpijsosxdvz.supabase.co','https://qpczaqrnxjncetotuhwl.supabase.co'];
 if(!allowed.includes(cfg.url)||template.split('__SUPABASE_HTTPS__').length!==3||template.split('__SUPABASE_WSS__').length!==3)throw Error('Política de conexão inválida');
 return template.replaceAll('__SUPABASE_HTTPS__',cfg.url).replaceAll('__SUPABASE_WSS__',cfg.url.replace('https:','wss:'));
}
function verifyPublicArtifact(dir){
 for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
  const p=path.join(dir,entry.name);
  if(entry.isDirectory()){verifyPublicArtifact(p);continue;}
  if(!entry.isFile())throw Error('Artefato inesperado');
  if(/\.(png|jpe?g|webp|ico)$/i.test(entry.name))continue;
  if(inspect(entry.name,fs.readFileSync(p,'utf8')).length)throw Error('Possível dado privado no artefato');
 }
}
function packagingTests(validate,html,headers){
 const p={url:'https://qpczaqrnxjncetotuhwl.supabase.co',publishableKey:'sb_'+'publishable_'+'synthetic',environment:'PRODUCAO',siteOrigin:'https://prod.example.com',peerOrigin:'https://dev.example.com',sitePath:'/',deploymentEnabled:true,productionEnabled:true,mfaEnabled:true,allowLocalhost:false};
 let n=0;const check=x=>{if(!x)throw Error('test failure');n++};
 const reject=c=>{let failed=false;try{preparePublicConfig(c,validate)}catch{failed=true}check(failed)};
 check(preparePublicConfig(JSON.stringify(p),validate).environment==='PRODUCAO');reject({...p,credential:'synthetic'});reject({...p,deploymentEnabled:false});reject({...p,mfaEnabled:false});reject({...p,sitePath:'/foo/'});reject({...p,allowLocalhost:true});reject({...p,publishableKey:'invalid'});reject({...p,url:'https://sshhyqywxwpijsosxdvz.supabase.co'});reject({...p,peerOrigin:p.siteOrigin});
 check(rewriteHtml(html,'PRODUCAO').includes('content="PRODUCAO"'));check(rewriteHtml(html,'TESTES').includes('Somente dados fictícios'));
 const d={...p,url:'https://sshhyqywxwpijsosxdvz.supabase.co',environment:'TESTES',productionEnabled:false};
 const h=renderHeaders(headers,d);check(h.includes(d.url));check(!h.includes(p.url));check(h.includes('wss://sshhyqywxwpijsosxdvz.supabase.co'));check(!h.includes('__SUPABASE_'));check(!renderHeaders(headers,p).includes(d.url));
 return n;
}
const root=path.resolve(__dirname,'..'),w={};
vm.runInNewContext(fs.readFileSync(path.join(root,'js/environment.js'),'utf8'),{window:w});
const validate=w.SellerProEnvironment.validate;
const template=fs.readFileSync(path.join(root,'index.html'),'utf8');
const headers=fs.readFileSync(path.join(root,'deploy/cloudflare-static-headers'),'utf8');
if(process.argv.includes('--self-test')){console.log(packagingTests(validate,template,headers)+' verificações de empacotamento aprovadas');process.exit(0);}
let output;
try{
 const cfg=preparePublicConfig(process.env.SELLERPRO_PUBLIC_CONFIG,validate);
 const dst=path.join(root,'dist');if(fs.existsSync(dst))throw Error('Diretório dist já existe; revise antes de gerar novamente.');
 output=fs.mkdtempSync(path.join(root,'dist-sec-'));
 function safeCopy(src,dest){if(!fs.lstatSync(src).isFile())throw Error('Arquivo inesperado');fs.copyFileSync(src,dest);}
 fs.writeFileSync(path.join(output,'index.html'),rewriteHtml(template,cfg.environment));
 for(const [dir,ext] of [['css',/\.css$/i],['js',/\.js$/i],['assets',/\.(png|jpe?g|svg|webp|ico)$/i]]){
  const from=path.join(root,dir),to=path.join(output,dir);fs.mkdirSync(to);
  for(const name of fs.readdirSync(from)){if(!ext.test(name))throw Error('Arquivo não permitido no frontend');if(dir==='js'&&name==='config.js')continue;safeCopy(path.join(from,name),path.join(to,name));}
 }
 fs.writeFileSync(path.join(output,'js/config.js'),"'use strict';\nwindow.SELLERPRO_CONFIG=Object.freeze("+JSON.stringify(cfg)+");\n");
 if(fs.existsSync(path.join(root,'logo.png')))safeCopy(path.join(root,'logo.png'),path.join(output,'logo.png'));
 fs.writeFileSync(path.join(output,'_headers'),renderHeaders(headers,cfg));
 // Comparação temporária com a interface da main em 4af8847, isolada no DEV.
 if(cfg.environment==='TESTES'&&cfg.siteOrigin==='https://sellerpro-chamados-dev.pages.dev'){
  const prior=path.join(root,'deploy/comparacao-main'),dest=path.join(output,'comparar');
  fs.mkdirSync(dest);
  for(const dir of ['js','css','assets'])fs.cpSync(path.join(output,dir),path.join(dest,dir),{recursive:true});
  for(const name of ['js/app.js','css/style.css'])safeCopy(path.join(prior,name),path.join(dest,name));
  const old=rewriteHtml(fs.readFileSync(path.join(prior,'index.html'),'utf8'),'TESTES')
   .replace('TESTES · v0.46','TESTES · MAIN 4af8847 · v0.40-SEC').replace('Homologação v0.46','Comparação · v0.40-SEC');
  fs.writeFileSync(path.join(dest,'index.html'),old);
  fs.writeFileSync(path.join(dest,'js/config.js'),"window.SELLERPRO_CONFIG=Object.freeze("+JSON.stringify({...cfg,sitePath:'/comparar/'})+");");
 }
 verifyPublicArtifact(output);
 fs.renameSync(output,dst);output=null;console.log('Artefato estático preparado. Nenhum upload executado.');
}catch(e){if(output&&fs.existsSync(output))fs.rmSync(output,{recursive:true,force:true});console.error('Empacotamento bloqueado. Verifique a configuração pública e o template.');process.exitCode=1;}
