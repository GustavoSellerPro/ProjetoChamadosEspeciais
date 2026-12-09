'use strict';
const vm=require('node:vm'),fs=require('node:fs');const w={};for(const name of ['environment','mfa'])vm.runInNewContext(fs.readFileSync('js/'+name+'.js','utf8'),{window:w});const environmentValidate=w.SellerProEnvironment.validate,createMfa=w.SellerProMfa.create;
async function tests(){
 let n=0;const eq=(a,b)=>{if(a!==b)throw Error('assertion');n++};
 const fakeKey='sb_'+'publishable_'+'test_only';
 const p={url:'https://qpczaqrnxjncetotuhwl.supabase.co',environment:'PRODUCAO',publishableKey:fakeKey,siteOrigin:'https://prod.example.com',peerOrigin:'https://dev.example.com',sitePath:'/',deploymentEnabled:true,mfaEnabled:true,productionEnabled:true,allowLocalhost:false};
 const d={...p,url:'https://sshhyqywxwpijsosxdvz.supabase.co',environment:'TESTES',siteOrigin:p.peerOrigin,peerOrigin:p.siteOrigin,productionEnabled:false};
 const loc=c=>({origin:c.siteOrigin,pathname:'/'});
 eq(environmentValidate(p,loc(p),'PRODUCAO'),true);eq(environmentValidate(d,loc(d),'TESTES'),true);eq(environmentValidate({...d,url:p.url},loc(d),'TESTES'),false);eq(environmentValidate({...p,url:d.url},loc(p),'PRODUCAO'),false);eq(environmentValidate({...p,deploymentEnabled:false},loc(p),'PRODUCAO'),false);eq(environmentValidate({...d,mfaEnabled:false},loc(d),'TESTES'),false);eq(environmentValidate({...p,peerOrigin:p.siteOrigin},loc(p),'PRODUCAO'),false);eq(environmentValidate({...p,publishableKey:'invalid'},loc(p),'PRODUCAO'),false);eq(environmentValidate(p,{origin:'http://localhost:8080',pathname:'/'},'PRODUCAO'),false);eq(environmentValidate({...d,allowLocalhost:true},{origin:'http://localhost:8080',pathname:'/'},'TESTES'),true);eq(environmentValidate(d,{origin:'https://other.example.com',pathname:'/'},'TESTES'),false);eq(environmentValidate(p,{...loc(p),pathname:'/other'},'PRODUCAO'),false);eq(environmentValidate(p,loc(p),'TESTES'),false);eq(environmentValidate({...p,siteOrigin:'https://gustavosellerpro.github.io'}, {origin:'https://gustavosellerpro.github.io',pathname:'/'},'PRODUCAO'),false);eq(environmentValidate(null,loc(p),'PRODUCAO'),false);
 const localOnly={...d,localOnly:true,siteOrigin:'http://127.0.0.1:8765',peerOrigin:'',allowLocalhost:true};
 eq(environmentValidate(localOnly,loc(localOnly),'TESTES'),true);
 eq(environmentValidate(localOnly,{...loc(localOnly),pathname:'/index.html'},'TESTES'),true);
 eq(environmentValidate(localOnly,{origin:'http://localhost:8765',pathname:'/'},'TESTES'),false);
 eq(environmentValidate(localOnly,{origin:'http://127.0.0.1:8766',pathname:'/'},'TESTES'),false);
 eq(environmentValidate({...localOnly,url:p.url},loc(localOnly),'TESTES'),false);
 eq(environmentValidate({...localOnly,productionEnabled:true},loc(localOnly),'TESTES'),false);
 eq(environmentValidate({...localOnly,allowLocalhost:false},loc(localOnly),'TESTES'),false);
 eq(environmentValidate({...localOnly,peerOrigin:p.siteOrigin},loc(localOnly),'TESTES'),false);
 eq(environmentValidate({...p,localOnly:true},loc(p),'PRODUCAO'),false);
 eq(environmentValidate(localOnly,{...loc(localOnly),pathname:'/other'},'TESTES'),false);
 let level='aal1',factors=[],calls=0,apiError=false;const result=data=>({data,error:null});const auth={mfa:{getAuthenticatorAssuranceLevel:async()=>apiError?{error:true}:result({currentLevel:level,nextLevel:factors.some(x=>x.status==='verified')?'aal2':'aal1'}),listFactors:async()=>result({all:factors}),enroll:async()=>{factors.push({id:'synthetic-id',factor_type:'totp',status:'unverified'});return result({id:'synthetic-id',totp:{secret:'SYNTHETIC_TEST_VALUE'}})},challengeAndVerify:async({factorId,code})=>{calls++;if(code!=='123456')return {error:true};factors.find(x=>x.id===factorId).status='verified';level='aal2';return result({})},unenroll:async({factorId})=>{factors=factors.filter(x=>x.id!==factorId);return result({id:factorId})}}};
 const m=createMfa(auth);const reject=async fn=>{let rejected=false;try{await fn()}catch{rejected=true}eq(rejected,true)};
 eq((await m.state()).allowed,true);eq((await m.state()).required,false);
 const en=await m.enroll();eq(en.id,'synthetic-id');eq((await m.state()).pending.length,1);await reject(()=>m.enroll());await reject(()=>m.verify(en.id,'bad'));eq(calls,0);await reject(()=>m.verify(en.id,'999999'));eq((await m.state()).required,false);eq((await m.verify(en.id,'123456')).allowed,true);level='aal1';eq((await m.state()).allowed,false);await reject(()=>m.cancelPending(en.id));eq((await m.verify(en.id,'123456')).level,'aal2');await reject(()=>m.enroll());apiError=true;await reject(()=>m.state());apiError=false;level='aal1';factors=[];const again=await m.enroll();eq((await m.cancelPending(again.id)).pending.length,0);
 // Fail closed for incomplete, unknown or duplicated factors.
 level='aal1';
 for(const bad of [[null],[{id:'bad',factor_type:'totp',status:'unknown'}],[{factor_type:'totp',status:'verified'}],[{id:'bad',status:'verified'}],[{id:'same',factor_type:'totp',status:'verified'},{id:'same',factor_type:'totp',status:'unverified'}]]){factors=bad;await reject(()=>m.state());}
 factors=[{id:'phone-only',factor_type:'phone',status:'verified'}];await reject(()=>m.state());
 factors=[{id:'valid',factor_type:'totp',status:'verified'}];eq((await m.state()).allowed,false);
 factors=[];eq((await m.state()).allowed,true);
 return n;
}
tests().then(n=>console.log(n+' testes sintéticos aprovados')).catch(()=>{console.error('Teste falhou');process.exitCode=1});
