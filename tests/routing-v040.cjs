'use strict';
function routingReady(c){
 const urls={TESTES:'https://sshhyqywxwpijsosxdvz.supabase.co',PRODUCAO:'https://qpczaqrnxjncetotuhwl.supabase.co'};
 return !!c&&Object.prototype.hasOwnProperty.call(urls,c.environment)&&c.url===urls[c.environment]&&c.enabled==='SIM'&&c.sourceClass===(c.environment==='TESTES'?'SYNTHETIC':'REAL')&&c.oldId!==c.newId&&[c.oldId,c.newId].every(x=>typeof x==='string'&&/^[A-Za-z0-9_-]{12,}$/.test(x));
}
function sourceHashesAllowed(mode,ids,digests){
 if(!['TESTES','PRODUCAO'].includes(mode)||!Array.isArray(ids)||ids.length!==2||!Array.isArray(digests)||digests.length!==2)return false;
 const known=new Set(["0aebb80796200132faf55feb7e652e5daaa062562e6dcda3545b365e591b8b38","89bff6df389ea5361b4c469be8a5e998af2db7a4435c334fdf151e82bc08aaeb","0bf5b1c133c9ec4aab9020d582c2fe86c77885a702a96622dc7bd20629a33ada"]);
 return digests.every(x=>/^[a-f0-9]{64}$/.test(x)&&(mode==='PRODUCAO'||!known.has(x)));
}
function routingTests(){
 const d={environment:'TESTES',url:'https://sshhyqywxwpijsosxdvz.supabase.co',enabled:'SIM',sourceClass:'SYNTHETIC',oldId:'synthetic-old-01',newId:'synthetic-new-01'};
 const prod={...d,environment:'PRODUCAO',url:'https://qpczaqrnxjncetotuhwl.supabase.co',sourceClass:'REAL'};
 const cases=[[routingReady(d),true],[routingReady(prod),true],[routingReady({...d,url:prod.url}),false],[routingReady({...prod,url:d.url}),false],[routingReady({...d,enabled:''}),false],[routingReady({...d,sourceClass:'REAL'}),false],[routingReady({...d,newId:d.oldId}),false],[routingReady({...d,oldId:''}),false],[routingReady(null),false],[sourceHashesAllowed('TESTES',[d.oldId,d.newId],['a'.repeat(64),'b'.repeat(64)]),true],[sourceHashesAllowed('TESTES',[d.oldId,d.newId],['a'.repeat(64),'89bff6df389ea5361b4c469be8a5e998af2db7a4435c334fdf151e82bc08aaeb']),false],[sourceHashesAllowed('TESTES',[d.oldId,d.newId],['not-a-hash','b'.repeat(64)]),false]];
 for(const [a,b] of cases)if(a!==b)throw Error('routing test failed');return cases.length;
}
console.log(routingTests()+' testes de roteamento aprovados');
