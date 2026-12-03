'use strict';
window.SellerProCategorySearch=(function(){const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').trim();return Object.freeze({norm,matches:(text,query)=>norm(query).split(/\s+/).filter(Boolean).every(t=>norm(text).includes(t))})})();
