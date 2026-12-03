# v0.36 — Relatórios gerenciais (TESTES)

- Página única em Administração, filtros 7/30/90 dias, mês ou período personalizado (até 366 dias). SVG/HTML locais: barras de fluxo e conferência, linha de estoque observado, rosca de categorias, barras de produtividade e antiguidade. Indicadores e detalhes de casos/tickets clicáveis; paginação de 50 registros.
- Recebidos por criação; resolvidos e desistências por status atual e última data registrada de encerramento. Não recupera ciclos anteriores reabertos ou casos excluídos. Razão de volumes não é taxa da mesma coorte. Categorias atuais, incluindo hierarquia. Produtividade apenas tratativas Seller Pro.
- Resposta Amazon: intervalo da comunicação imediatamente anterior Seller Pro para resposta no mesmo ticket, amostra explícita. Intervalos de comunicações até 5 dias corridos, não auditoria integral de cobrança. Sem extrapolação de registros sem ticket.
- Retratos a cada 30 min em pg_cron, última observação do dia; hoje usa consulta atual. Somente dias observados no denominador de conferência, ativos presentes no retrato. Cobertura parcial explicitada; sem retropreenchimento. Estoque e faixas de antiguidade atuais. Migrações 030 e 031 aplicadas somente a testes; rotina da v0.35 preservada.
- Exportação XLSX real (ZIP OOXML, células de texto/número, abas), CSV UTF-8 BOM com proteção contra fórmulas e PDF via diálogo de impressão/Salvar como PDF. Relatório completo agregado ou seção; detalhes exportam a página exibida. Sem envio externo.
- 17 testes SQL transacionais aprovados após correção de ambiguidade de data; registros fictícios revertidos. Validação visual autenticada pendente.

## Revisão v0.36-r2

Filtros globais de situação (geral, ativos, encerrados, resolvidos), categoria principal e subcategoria (inclui descendentes). Todos os gráficos, tabelas, indicadores, detalhes e exportações usam o recorte. Pizza agrupada por raiz; ao escolher categoria/subcategoria mostra o próximo nível. População da pizza e antiguidade: ativos agora e encerrados no período; média de resolução exclui desistências. Escala de contagem inteira. Retratos por caso coletados a cada 30 min na rotina existente; filtros históricos representam a coorte de situação/categoria atual, sem reconstruir classificação passada, e somente dias com cobertura por caso. Migração 20261203123318 em testes. 16 asserções SQL aprovadas; registros fictícios revertidos.

## Revisão v0.36-r3

Estado visual de carregamento acompanha a consulta real: gráficos e tabelas acinzentados, rótulo Atualizando e indicador animado, controles de filtro continuam disponíveis. Exportações e detalhes antigos bloqueados durante a consulta. Respostas fora de ordem não encerram o carregamento mais recente. Sucesso registra hora; falha e período inválido limpam dados e encerram o indicador. Detalhamento também possui feedback de carregamento. Sem mudanças no banco.
