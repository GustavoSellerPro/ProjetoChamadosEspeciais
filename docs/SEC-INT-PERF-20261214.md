# v0.41-INT / v0.42-PERF — preparação

Homologação declarada pelo responsável: QR Code exibido e exclusão de funcionário de teste concluída. Não equivale a teste independente de recuperação por e-mail ou contingência MFA.

Integrações: o teste executa Code.gs e Monitoramento.gs reais em VM com serviços Google simulados, sem rede. O erro HTTP do webhook não deve registrar o corpo de resposta, para reduzir exposição de informações. O candidato não foi instalado em nenhuma planilha. Fontes DEV e segredo exclusivo ainda necessários; preservar as integrações oficiais.

Produção: os dois jobs pg_cron estão inativos; último registro de execução 04/12/2026, 14h30 Brasília, sem falhas registradas no histórico consultado. Horário cadastrado: 0,30 11-20 * * 1-5 (avaliar timezone real antes de reativar). Não ativar nenhum job nesta etapa. Investigar propósito e duplicidade com rotinas externas. Não inferir interrupção de todas as automações.

Desempenho: vinte FKs sem índice de cobertura confirmadas no catálogo DEV. Candidato aditivo com índices simples, sem exclusão de índices existentes. As tabelas afetadas têm poucas linhas estimadas; ganho real não demonstrado. Quatorze índices sem uso registrado mantidos. Não reproduzir automaticamente em produção; revisar volume, carga, cobertura e janela. Backup de produção e ensaio de restauração continuam obrigatórios.
