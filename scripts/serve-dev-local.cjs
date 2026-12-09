'use strict';
// Servidor de homologação local: somente loopback, nenhum upload ou dependência npm.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),http=require('node:http');
const root=path.resolve(__dirname,'..'), origin='http://127.0.0.1:8765', host='127.0.0.1:8765';
const w={};vm.runInNewContext(fs.readFileSync(path.join(root,'js/environment.js'),'utf8'),{window:w});
const validate=w.SellerProEnvironment.validate;
function makeConfig(key){
 const c={url:'https://sshhyqywxwpijsosxdvz.supabase.co',publishableKey:key,environment:'TESTES',siteOrigin:origin,peerOrigin:'',sitePath:'/',deploymentEnabled:true,productionEnabled:false,mfaEnabled:true,allowLocalhost:true,localOnly:true};
 if(!validate(c,{origin,pathname:'/'},'TESTES'))throw Error('Chave publicável DEV inválida.');
 return c;
}
function requestPath(raw,requestHost){
 if(requestHost!==host||typeof raw!=='string'||!raw.startsWith('/')||raw.startsWith('//'))return null;
 const p=raw.split('?')[0];
 if(p.includes('%')||p.includes('\\')||p.includes('#'))return null;
 if(p==='/'||p==='/index.html')return 'index.html';
 if(p==='/logo.png')return 'logo.png';
 const m=/^\/(css|js|assets)\/([a-z0-9_.-]+)$/i.exec(p);
 if(!m||m[2].startsWith('.'))return null;
 const exts={css:/\.css$/i,js:/\.js$/i,assets:/\.(png|jpe?g|svg|webp|ico)$/i};
 return exts[m[1]]?.test(m[2])?m[1]+'/'+m[2]:null;
}
function tests(){
 let n=0;const check=v=>{if(!v)throw Error('Falha no teste local');n++};
 const c=makeConfig('sb_publishable_synthetic');check(c.localOnly===true&&c.productionEnabled===false);
 try{makeConfig('sb_secret_synthetic');throw Error('accepted secret')}catch(e){check(e.message==='Chave publicável DEV inválida.')}
 for(const [p,h,want] of [['/',host,'index.html'],['/index.html?code=synthetic',host,'index.html'],['/js/config.js',host,'js/config.js'],['/css/style.css',host,'css/style.css'],['/assets/logo.png',host,'assets/logo.png'],['/docs/secret.md',host,null],['/.git/config',host,null],['/assets/a.sql',host,null],['/js/%2e%2e/docs/a.js',host,null],['//example.invalid/js/config.js',host,null],['/', 'localhost:8765',null],['/', 'example.invalid',null],['/backup.backup',host,null]])check(requestPath(p,h)===want);
 return n;
}
if(process.argv.includes('--self-test')){console.log(tests()+' verificações locais aprovadas');process.exit(0);}
let cfg;
try{cfg=makeConfig(process.env.SELLERPRO_DEV_PUBLISHABLE_KEY||'');}catch{console.error('Informe somente a Publishable key do projeto DEV na variável SELLERPRO_DEV_PUBLISHABLE_KEY.');process.exit(1);}
const cfgSource="'use strict';\nwindow.SELLERPRO_CONFIG=Object.freeze("+JSON.stringify(cfg)+");\n";
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.ico':'image/x-icon'};
function send(res,status,type,body,method){res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY'});res.end(method==='HEAD'?undefined:body);}
const server=http.createServer((req,res)=>{
 try{
  if(!['GET','HEAD'].includes(req.method))return send(res,405,'text/plain','Método inválido',req.method);
  const p=requestPath(req.url,req.headers.host);if(!p)return send(res,404,'text/plain','Não encontrado',req.method);
  if(p==='js/config.js')return send(res,200,mime['.js'],cfgSource,req.method);
  const file=path.join(root,p);if(!fs.existsSync(file)||!fs.lstatSync(file).isFile())return send(res,404,'text/plain','Não encontrado',req.method);
  let body=fs.readFileSync(file);
  if(p==='index.html')body=body.toString('utf8').replace('AMBIENTE DE TESTES · v0.38 · Homologação · Não utilizar para atendimento real','DEV LOCAL · v0.40-SEC · Somente dados fictícios').replace('Ambiente de desenvolvimento v0.38','Homologação local v0.40-SEC');
  return send(res,200,mime[path.extname(p).toLowerCase()]||'application/octet-stream',body,req.method);
 }catch{return send(res,500,'text/plain','Falha local',req.method);}
});
server.on('error',()=>{console.error('Não foi possível abrir a porta local 8765.');process.exitCode=1;});
server.listen(8765,'127.0.0.1',()=>console.log('DEV local disponível em '+origin+' — Ctrl+C para encerrar.'));
