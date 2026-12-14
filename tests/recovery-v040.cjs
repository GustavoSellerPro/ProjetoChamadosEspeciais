'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('js/app.js','utf8');
let checks=0;
function eq(a,b){assert.equal(a,b);checks++;}
function harness(opts={}){
 const els=new Map(),timers=[],calls={clients:0,updates:0,signouts:0,verify:0};
 function el(id){if(els.has(id))return els.get(id);const classes=new Set(),button={disabled:false};const x={value:'',textContent:'',classList:{add:k=>classes.add(k),remove:k=>classes.delete(k),contains:k=>classes.has(k),toggle:(k,v)=>v?classes.add(k):classes.delete(k)},querySelector:s=>s==='button.primary'?button:{append:()=>{}},append:()=>{},replaceChildren:()=>{},reset:()=>{}};els.set(id,x);return x;}
 const document={getElementById:el,querySelector:()=>({content:'TESTES'}),querySelectorAll:()=>[],createElement:()=>({})};
 let callback,verified=!opts.mfa,valid=true;
 const auth={onAuthStateChange:f=>{callback=f;return {}},getUser:async()=>({data:{user:{id:valid?'synthetic-user':'wrong-user'}},error:null}),updateUser:async()=>{calls.updates++;return {error:opts.updateError?{}:null}},signOut:async()=>{calls.signouts++;return {error:opts.signoutError?{}:null}}};
 const mfa={state:async()=>({allowed:verified,required:!!opts.mfa,factors:opts.mfa?[{id:'synthetic-factor',name:'Test'}]:[]}),verify:async(id,code)=>{calls.verify++;if(id!=='synthetic-factor'||code!=='123456')throw Error('invalid');verified=true;}};
 const window={SELLERPRO_CONFIG:{url:'https://dev.example.com',publishableKey:'sb_publishable_synthetic_only'},SellerProEnvironment:{validate:()=>true},SellerProMfa:{create:()=>mfa},supabase:{createClient:(u,k,c)=>{calls.clients++;calls.config=c.auth;return {auth}}},location:{search:opts.search??'?recovery=1',hash:opts.hash??'',pathname:'/',origin:'https://dev.example.com',replace:()=>{}},history:{replaceState:()=>{}},setTimeout:(fn,delay)=>timers.push({fn,delay})};
 vm.runInNewContext(source,{window,document,URLSearchParams});
 const tick=async(max)=>{const run=timers.filter(t=>t.delay<=max);for(const t of run){timers.splice(timers.indexOf(t),1);t.fn();}for(let i=0;i<8;i++)await Promise.resolve();};
 const emit=(event)=>callback(event,{user:{id:'synthetic-user'}});
 const hidden=id=>el(id).classList.contains('hidden');
 const submit=async id=>el(id).onsubmit({preventDefault:()=>{},target:el(id)});
 const passwords=(p,q=p)=>{el('recoveryNewPassword').value=p;el('recoveryConfirmPassword').value=q;};
 return {calls,el,emit,tick,hidden,submit,passwords,invalidate:()=>{valid=false;}};
}
async function main(){
 let h=harness();eq(h.calls.clients,1);eq(h.calls.config.persistSession,false);eq(h.calls.config.autoRefreshToken,false);eq(h.calls.config.detectSessionInUrl,true);eq(h.hidden('appShell'),true);
 h.emit('INITIAL_SESSION');await h.tick(2000);eq(h.hidden('recoveryPasswordForm'),true);h.passwords('synthetic-pass-123');await h.submit('recoveryPasswordForm');eq(h.calls.updates,0);
 h=harness();h.emit('PASSWORD_RECOVERY');await h.tick(0);eq(h.hidden('recoveryPasswordForm'),false);eq(h.hidden('appShell'),true);h.passwords('short');await h.submit('recoveryPasswordForm');eq(h.calls.updates,0);h.passwords('synthetic-pass-123','different-pass-123');await h.submit('recoveryPasswordForm');eq(h.calls.updates,0);h.passwords('synthetic-pass-123');await h.submit('recoveryPasswordForm');eq(h.calls.updates,1);eq(h.calls.signouts,1);eq(h.hidden('appShell'),true);eq(h.hidden('recoveryPasswordForm'),true);await h.submit('recoveryPasswordForm');eq(h.calls.updates,1);
 h=harness({mfa:true});h.emit('PASSWORD_RECOVERY');await h.tick(0);eq(h.hidden('mfaChallengeForm'),false);eq(h.hidden('recoveryPasswordForm'),true);h.passwords('synthetic-pass-123');await h.submit('recoveryPasswordForm');eq(h.calls.updates,0);h.el('mfaFactor').value='synthetic-factor';h.el('mfaCode').value='000000';await h.submit('mfaChallengeForm');eq(h.hidden('recoveryPasswordForm'),true);h.el('mfaCode').value='123456';await h.submit('mfaChallengeForm');eq(h.hidden('recoveryPasswordForm'),false);eq(h.calls.verify,2);await h.submit('recoveryPasswordForm');eq(h.calls.updates,1);
 h=harness();h.emit('PASSWORD_RECOVERY');await h.tick(0);h.invalidate();h.passwords('synthetic-pass-123');await h.submit('recoveryPasswordForm');eq(h.calls.updates,0);eq(h.hidden('recoveryPasswordForm'),true);
 h=harness({updateError:true});h.emit('PASSWORD_RECOVERY');await h.tick(0);h.passwords('synthetic-pass-123');await h.submit('recoveryPasswordForm');eq(h.calls.signouts,0);eq(h.hidden('appShell'),true);eq(h.el('authMessage').classList.contains('error'),true);
 h=harness({signoutError:true});h.emit('PASSWORD_RECOVERY');await h.tick(0);h.passwords('synthetic-pass-123');await h.submit('recoveryPasswordForm');eq(h.hidden('appShell'),true);eq(h.el('authMessage').classList.contains('error'),true);
 h=harness({search:'',hash:'#type=recovery'});h.emit('PASSWORD_RECOVERY');await h.tick(0);eq(h.hidden('recoveryPasswordForm'),false);
 console.log(checks+' verificações sintéticas de recuperação aprovadas');
}
main().catch(e=>{console.error(e);process.exitCode=1});
