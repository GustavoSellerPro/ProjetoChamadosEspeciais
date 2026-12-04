'use strict';
const {readFileSync}=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const w={};vm.runInNewContext(readFileSync('js/config.js','utf8'),{window:w});vm.runInNewContext(readFileSync('js/environment.js','utf8'),{window:w});
const v=w.SellerProEnvironment.validate,c=w.SELLERPRO_CONFIG,t={origin:'https://gustavosellerpro.github.io',pathname:'/ProjetoChamadosEspeciais/'};
const cases=[
 ['teste correto',c,t,'TESTES',true],
 ['index',c,{...t,pathname:t.pathname+'index.html'},'TESTES',true],
 ['localhost',c,{origin:'http://localhost:8080',pathname:'/'},'TESTES',true],
 ['outra origem',c,{origin:'https://example.com',pathname:t.pathname},'TESTES',false],
 ['outro caminho',c,{...t,pathname:'/outro/'},'TESTES',false],
 ['url trocada',{...c,url:'https://sshhyqywxwpijsosxdvz.supabase.co'},t,'TESTES',false],
 ['meta trocada',c,t,'PRODUCAO',false],
 ['chave secreta',{...c,publishableKey:'sb_secret_exemplo'},t,'TESTES',false],
 ['sem config',null,t,'TESTES',false],
 ['produção desativada',{...c,environment:'PRODUCAO',url:'https://sshhyqywxwpijsosxdvz.supabase.co',siteOrigin:'https://example.com',sitePath:'/'},{origin:'https://example.com',pathname:'/'},'PRODUCAO',false],
 ['produção mesma origem',{...c,environment:'PRODUCAO',url:'https://sshhyqywxwpijsosxdvz.supabase.co',siteOrigin:t.origin,sitePath:'/prod/',productionEnabled:true},{...t,pathname:'/prod/'},'PRODUCAO',false],
 ['produção hipotética configurada',{...c,environment:'PRODUCAO',url:'https://sshhyqywxwpijsosxdvz.supabase.co',siteOrigin:'https://example.com',sitePath:'/',productionEnabled:true},{origin:'https://example.com',pathname:'/'},'PRODUCAO',true]
];for(const [name,config,location,mode,expected] of cases)assert.equal(v(config,location,mode),expected,name);console.log(cases.length+' verificações de configuração passaram. Nenhuma conexão realizada.');
