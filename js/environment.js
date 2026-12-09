'use strict';
function environmentValidate(config,location,mode){
 const urls={TESTES:'https://sshhyqywxwpijsosxdvz.supabase.co',PRODUCAO:'https://qpczaqrnxjncetotuhwl.supabase.co'};
 const https=s=>typeof s==='string'&&/^https:\/\/[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?(?::443)?$/i.test(s);
 if(!config||!location||!Object.prototype.hasOwnProperty.call(urls,mode)||config.environment!==mode||config.deploymentEnabled!==true||config.mfaEnabled!==true||config.url!==urls[mode]||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(config.publishableKey||''))return false;
 // Local-only DEV is a separate, explicit mode; hosted builds still reject the extra flag.
 if(config.localOnly===true)return mode==='TESTES'&&config.productionEnabled===false&&config.allowLocalhost===true&&config.siteOrigin==='http://127.0.0.1:8765'&&config.peerOrigin===''&&config.sitePath==='/'&&location.origin===config.siteOrigin&&['/','/index.html'].includes(location.pathname);
 if(!https(config.siteOrigin)||!https(config.peerOrigin)||config.siteOrigin===config.peerOrigin||[urls.TESTES,urls.PRODUCAO,'https://gustavosellerpro.github.io'].includes(config.siteOrigin)||[urls.TESTES,urls.PRODUCAO,'https://gustavosellerpro.github.io'].includes(config.peerOrigin))return false;
 if(typeof config.sitePath!=='string'||!/^\/(?:[A-Za-z0-9_-]+\/)*$/.test(config.sitePath))return false;
 if(mode==='PRODUCAO'&&(config.productionEnabled!==true||config.allowLocalhost!==false))return false;
 if(mode==='TESTES'&&config.productionEnabled!==false)return false;
 const local=mode==='TESTES'&&config.allowLocalhost===true&&/^http:\/\/(?:localhost|127\.0\.0\.1):[0-9]+$/.test(location.origin);
 return (location.origin===config.siteOrigin||local)&&[config.sitePath,config.sitePath+'index.html'].includes(location.pathname);
}
window.SellerProEnvironment=Object.freeze({validate:environmentValidate});
