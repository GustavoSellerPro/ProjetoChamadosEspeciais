'use strict';
// v0.39-r1 — consultas automáticas apenas no expediente de Brasília.
(function(root){
 const fmt=new Intl.DateTimeFormat('en-US',{timeZone:'America/Sao_Paulo',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 function minutos(date=new Date()){const p=Object.fromEntries(fmt.formatToParts(date).map(x=>[x.type,x.value]));return ['Mon','Tue','Wed','Thu','Fri'].includes(p.weekday)?Number(p.hour)*60+Number(p.minute):-1;}
 function emExpediente(date=new Date()){const m=minutos(date);return m>=480&&m<1080;}
 function alertaAtraso(ultimo,date=new Date()){const m=minutos(date);return m>=525&&m<1080&&(!ultimo||date.getTime()-new Date(ultimo).getTime()>45*60000);}
 root.SellerProHorario=Object.freeze({intervalo:30*60000,emExpediente,alertaAtraso});
})(window);
