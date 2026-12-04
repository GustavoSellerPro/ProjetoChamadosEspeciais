const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const root=path.resolve(__dirname,'..');const win={};new Function('window',fs.readFileSync(path.join(root,'js/horario.js'),'utf8'))(win);
const h=win.SellerProHorario;const cases=[['2026-12-04T10:59:59Z',false],['2026-12-04T11:00:00Z',true],['2026-12-04T20:30:00Z',true],['2026-12-04T20:59:59Z',true],['2026-12-04T21:00:00Z',false],['2026-12-05T15:00:00Z',false],['2026-12-06T15:00:00Z',false],['2026-12-07T11:00:00Z',true]];
for(const [date,want] of cases)assert.equal(h.emExpediente(new Date(date)),want,date);
assert.equal(h.intervalo,1800000);
assert.equal(h.alertaAtraso(null,new Date('2026-12-07T11:10:00Z')),false);
assert.equal(h.alertaAtraso(null,new Date('2026-12-07T11:45:00Z')),true);
assert.equal(h.alertaAtraso(null,new Date('2026-12-06T17:00:00Z')),false);
for(const file of ['app','health','operacional','automacoes']){const s=fs.readFileSync(path.join(root,'js',file+'.js'),'utf8');new Function(s);assert.match(s,/setInterval\(\(\)=>\{if\(window\.SellerProHorario\.emExpediente\(\)&&/);assert.match(s,/},window\.SellerProHorario\.intervalo\);/)}
console.log('Horário comercial, limites e quatro timers: OK');
