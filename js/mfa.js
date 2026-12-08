'use strict';
function createMfa(auth){
 const fail=()=>{throw new Error('Não foi possível validar a autenticação de dois fatores. Tente novamente ou procure o administrador.')};
 const unwrap=async p=>{let r;try{r=await p}catch{fail()}if(!r||r.error||!r.data)fail();return r.data};
 const state=async()=>{const a=await unwrap(auth.mfa.getAuthenticatorAssuranceLevel());const f=await unwrap(auth.mfa.listFactors());if(!Array.isArray(f.all)||!['aal1','aal2'].includes(a.currentLevel)||!['aal1','aal2'].includes(a.nextLevel))fail();const verified=f.all.filter(x=>x.status==='verified');const totp=verified.filter(x=>x.factor_type==='totp');const required=a.nextLevel==='aal2'||verified.length>0;if(required&&a.currentLevel!=='aal2'&&!totp.length)fail();return {required,allowed:!required||a.currentLevel==='aal2',level:a.currentLevel,factors:totp.map(x=>({id:x.id,name:x.friendly_name||'Autenticador'})),pending:f.all.filter(x=>x.status==='unverified'&&x.factor_type==='totp').map(x=>x.id)}};
 const enroll=async()=>{const st=await state();if(!st.allowed||st.required||st.pending.length)throw new Error('Já existe um autenticador ou cadastro pendente. Revise-o antes de continuar.');const d=await unwrap(auth.mfa.enroll({factorType:'totp',friendlyName:'Seller Pro',issuer:'Seller Pro'}));if(!d.id||typeof d.totp?.secret!=='string'||!d.totp.secret)fail();return {id:d.id,secret:d.totp.secret}};
 const verify=async(factorId,code)=>{if(typeof factorId!=='string'||!factorId||!/^\d{6}$/.test(String(code)))throw new Error('Informe o código de seis dígitos.');await unwrap(auth.mfa.challengeAndVerify({factorId,code:String(code)}));const st=await state();if(!st.required||!st.allowed||st.level!=='aal2')fail();return st};
 const cancelPending=async id=>{const st=await state();if(!st.allowed||!st.pending.includes(id))throw new Error('Somente um cadastro ainda não verificado pode ser cancelado.');await unwrap(auth.mfa.unenroll({factorId:id}));return state()};
 return Object.freeze({state,enroll,verify,cancelPending});
}
window.SellerProMfa=Object.freeze({create:createMfa});
