/** Seller Pro v0.33 — complemento de monitoramento para o Code.gs v0.32.
 * Adicione em um NOVO arquivo Monitoramento.gs, na planilha de respostas NOVA.
 * Não substitui onFormSubmit, os importadores ou o protocolo de recebimento v0.32.
 * Usa as propriedades WEBHOOK_URL e FORMS_WEBHOOK_SECRET já configuradas.
 */
function instalarMonitoramentoSaude() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss || ss.getId() !== SELLERPRO_FORM_NOVO_ID) {
    throw new Error('Abra o Apps Script vinculado à planilha NOVA de respostas.');
  }
  var cfg = formProps_();
  cfg.props.setProperty('SP33_HEARTBEAT_SPREADSHEET_ID', ss.getId());
  // Testa primeiro; somente cria o acionador se a telemetria for confirmada.
  verificarSaudeSistema();
  var existing = ScriptApp.getProjectTriggers().some(function(t) {
    return t.getHandlerFunction() === 'verificarSaudeSistema' &&
      t.getEventType() === ScriptApp.EventType.CLOCK;
  });
  if (!existing) {
    ScriptApp.newTrigger('verificarSaudeSistema').timeBased().everyHours(6).create();
    Logger.log('Monitoramento instalado: verificação a cada 6 horas.');
  } else {
    Logger.log('O acionador de monitoramento já existe.');
  }
}

/** Não lê, envia ou altera respostas; apenas verifica a planilha, URL e segredo. */
function verificarSaudeSistema() {
  var cfg = formProps_();
  var id = cfg.props.getProperty('SP33_HEARTBEAT_SPREADSHEET_ID');
  if (id !== SELLERPRO_FORM_NOVO_ID) {
    throw new Error('Execute instalarMonitoramentoSaude na planilha NOVA primeiro.');
  }
  var ss = SpreadsheetApp.openById(id);
  if (!cfg.names.every(function(name) { return !!ss.getSheetByName(name); })) {
    throw new Error('Aba configurada em SHEETS_TO_SYNC não encontrada.');
  }
  var response = UrlFetchApp.fetch(cfg.url, {
    method: 'post', contentType: 'application/json',
    payload: JSON.stringify({ tipo: 'heartbeat', origem_planilha: id }),
    headers: { 'x-forms-webhook-secret': cfg.secret },
    muteHttpExceptions: true, followRedirects: false
  });
  var code = response.getResponseCode();
  if (code !== 200) throw new Error('Verificação de saúde não confirmada. HTTP ' + code);
  var result;
  try { result = JSON.parse(response.getContentText()); }
  catch (e) { throw new Error('Verificação de saúde retornou JSON inválido.'); }
  if (!result || result.ok !== true || result.tipo !== 'heartbeat' || result.versao !== '0.33') {
    throw new Error('Verificação de saúde não confirmada pela v0.33.');
  }
  Logger.log('PING_OK — comunicação e registro de monitoramento confirmados.');
}
