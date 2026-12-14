/** CANDIDATO v0.40-SEC. Não substituir o script instalado antes da homologação.
 * Propriedades privadas: SELLERPRO_ENVIRONMENT, SELLERPRO_DEPLOYMENT_ENABLED=SIM,
 * FORMS_SOURCE_CLASS (SYNTHETIC/REAL), FORMS_HISTORICO_SHEET_ID, FORMS_NOVO_SHEET_ID,
 * WEBHOOK_URL, FORMS_WEBHOOK_SECRET, SHEETS_TO_SYNC. Nunca publicar valores.
 */
function routingReady(c){
 const urls={TESTES:'https://sshhyqywxwpijsosxdvz.supabase.co',PRODUCAO:'https://qpczaqrnxjncetotuhwl.supabase.co'};
 return !!c&&Object.prototype.hasOwnProperty.call(urls,c.environment)&&c.url===urls[c.environment]&&c.enabled==='SIM'&&c.sourceClass===(c.environment==='TESTES'?'SYNTHETIC':'REAL')&&c.oldId!==c.newId&&[c.oldId,c.newId].every(x=>typeof x==='string'&&/^[A-Za-z0-9_-]{12,}$/.test(x));
}
function sourceHashesAllowed(mode,ids,digests){
 if(!['TESTES','PRODUCAO'].includes(mode)||!Array.isArray(ids)||ids.length!==2||!Array.isArray(digests)||digests.length!==2)return false;
 const known=new Set(["0aebb80796200132faf55feb7e652e5daaa062562e6dcda3545b365e591b8b38","89bff6df389ea5361b4c469be8a5e998af2db7a4435c334fdf151e82bc08aaeb","0bf5b1c133c9ec4aab9020d582c2fe86c77885a702a96622dc7bd20629a33ada"]);
 return digests.every(x=>/^[a-f0-9]{64}$/.test(x)&&(mode==='PRODUCAO'||!known.has(x)));
}
function formProps_(){
  var p=PropertiesService.getScriptProperties(),url=p.getProperty('WEBHOOK_URL'),secret=p.getProperty('FORMS_WEBHOOK_SECRET');
  var c={environment:p.getProperty('SELLERPRO_ENVIRONMENT'),enabled:p.getProperty('SELLERPRO_DEPLOYMENT_ENABLED'),sourceClass:p.getProperty('FORMS_SOURCE_CLASS'),url:(url||'').replace(/\/functions\/v1\/receber-formulario$/,''),oldId:p.getProperty('FORMS_HISTORICO_SHEET_ID'),newId:p.getProperty('FORMS_NOVO_SHEET_ID')};
  if(!routingReady(c)||url!==c.url+'/functions/v1/receber-formulario'||!secret||secret.length<32)throw new Error('Configuração de integração incompatível; envio bloqueado.');
  var ids=[c.oldId,c.newId];
  var digests=ids.map(function(id){return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,id,Utilities.Charset.UTF_8).map(function(b){return ('0'+(b&255).toString(16)).slice(-2);}).join('');});
  if(!sourceHashesAllowed(c.environment,ids,digests))throw new Error('Origem incompatível com o ambiente; envio bloqueado.');
  var names=(p.getProperty('SHEETS_TO_SYNC')||'Respostas ao formulário 1').split(';').map(function(s){return s.trim();}).filter(Boolean);
  return {url:url,secret:secret,names:names,props:p,oldId:c.oldId,newId:c.newId};
}
function sourceId_(kind){var c=formProps_();return kind==='historico'?c.oldId:c.newId;}

function rowsToAnswers_(names, values) {
  var data = {};
  for (var i=0; i<names.length; i++) {
    var header = String(names[i] || '').trim();
    if (!header) continue;
    var value = values[i];
    if (Array.isArray(value)) value = value.join('; ');
    data[header] = String(value === null || value === undefined ? '' : value).trim();
  }
  return data;
}

function eventToPayload_(spreadsheetId, sheet, row, answers, enviadoEm) {
  return {
    origem_id: 'gsheet:' + spreadsheetId + ':' + sheet.getSheetId() + ':' + row,
    enviado_em: enviadoEm || null,
    respostas: answers
  };
}

function sendPayload_(payload, config) {
  var body = JSON.stringify(payload);
  var response = UrlFetchApp.fetch(config.url, {
    method: 'post',
    contentType: 'application/json',
    payload: body,
    headers: { 'x-forms-webhook-secret': config.secret },
    muteHttpExceptions: true,
    followRedirects: false
  });
  var code = response.getResponseCode();
  if (code < 200 || code >= 300) {
    throw new Error('Webhook respondeu HTTP ' + code + '. Consulte o diagnóstico no ambiente autorizado.');
  }
  return response.getContentText();
}

/** Executada automaticamente pelo acionador DA PLANILHA > Ao enviar formulário. */
function onFormSubmit(e) {
  if (!e || !e.range || !e.namedValues) {
    throw new Error('Não execute onFormSubmit manualmente. Envie uma resposta pelo Google Forms.');
  }
  var cfg = formProps_();
  var sheet = e.range.getSheet();
  if (cfg.names.indexOf(sheet.getName()) === -1) return;
  var answers = {};
  Object.keys(e.namedValues).forEach(function(key) {
    var values = e.namedValues[key] || [];
    answers[key] = Array.isArray(values) ? values.join('; ') : String(values);
  });
  if (sheet.getParent().getId() !== sourceId_('novo')) {
    throw new Error('Envios automáticos só são permitidos na planilha NOVA.');
  }
  var timestamp = sheet.getRange(e.range.getRow(), 1).getValue();
  var enviadoEm = timestamp instanceof Date && !isNaN(timestamp.getTime()) ? timestamp.toISOString() : null;
  var entry = eventToPayload_(sheet.getParent().getId(), sheet, e.range.getRow(), answers, enviadoEm);
  sendPayload_(entry, cfg);
  Logger.log('Resposta encaminhada à triagem: linha ' + e.range.getRow());
}

/** Rodar UMA VEZ no Apps Script. Pede autorização à conta Google. */
function instalarGatilho() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('Abra o Apps Script dentro da planilha de respostas.');
  if (ss.getId() !== sourceId_('novo')) {
    throw new Error('Instale o acionador somente na planilha NOVA. O histórico é importado manualmente.');
  }
  var existing = ScriptApp.getProjectTriggers().some(function(t) {
    return t.getHandlerFunction() === 'onFormSubmit' &&
      t.getEventType() === ScriptApp.EventType.ON_FORM_SUBMIT;
  });
  if (existing) { Logger.log('Gatilho onFormSubmit já existe.'); return; }
  ScriptApp.newTrigger('onFormSubmit').forSpreadsheet(ss).onFormSubmit().create();
  Logger.log('Gatilho instalado para ' + ss.getName());
}

/**
 * Importação RETROATIVA opcional para testes — executar manualmente.
 * Envia no máximo 100 linhas por execução, sem duplicar por ID da planilha/aba/linha.
 * Execute novamente até o log informar "Concluído".
 * NÃO é executada automaticamente para evitar importar dados históricos sem revisão.
 */
function importarHistorico() {
  return importarRespostas_(sourceId_('historico'), 'HISTORICO');
}

/** Importação opcional das respostas já enviadas ao formulário novo (inclusive o teste). */
function importarTesteNovo() {
  return importarRespostas_(sourceId_('novo'), 'NOVO');
}

/** Execução manual, 100 linhas por vez. Não instala gatilhos. */
function importarRespostas_(expectedId, purpose) {
  var cfg = formProps_();
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss || ss.getId() !== expectedId) throw new Error('Esta função não corresponde à planilha aberta.');
  var remaining = 100;
  var total = 0;
  var found = false;
  for (var s=0; s<cfg.names.length && remaining>0; s++) {
    var sheet = ss.getSheetByName(cfg.names[s]);
    if (!sheet) continue;
    found = true;
    if (sheet.getLastRow()<2) continue;
    var key = 'IMPORT_' + purpose + '_NEXT_ROW_' + sheet.getSheetId();
    var cursor = Math.max(2, Number(cfg.props.getProperty(key) || 2));
    var last = sheet.getLastRow();
    var headings = sheet.getRange(1,1,1,sheet.getLastColumn()).getDisplayValues()[0];
    while (cursor <= last && remaining > 0) {
      var count = Math.min(20,remaining,last-cursor+1);
      var range = sheet.getRange(cursor,1,count,sheet.getLastColumn());
      var rows = range.getDisplayValues();
      var dates = sheet.getRange(cursor,1,count,1).getValues();
      var entries = [];
      for (var i=0; i<rows.length; i++) {
        if (!rows[i].some(function(v){ return String(v || '').trim() !== ''; })) continue;
        var timestamp = dates[i][0];
        var sent = timestamp instanceof Date && !isNaN(timestamp.getTime()) ? timestamp.toISOString() : null;
        entries.push(eventToPayload_(ss.getId(),sheet,cursor+i,rowsToAnswers_(headings,rows[i]),sent));
      }
      // O cursor só avança após sucesso. IDs estáveis evitam duplicatas.
      if (entries.length) sendPayload_({ entradas: entries }, cfg);
      cursor += count;
      total += count;
      remaining -= count;
      cfg.props.setProperty(key,String(cursor));
    }
    Logger.log(sheet.getName() + ' → ' + (cursor>last ? 'Concluído' : 'Continuar na linha '+cursor));
  }
  if (!found) throw new Error('Aba não encontrada. Verifique SHEETS_TO_SYNC nas Propriedades do script.');
  Logger.log('Linhas percorridas nesta execução: ' + total);
}
