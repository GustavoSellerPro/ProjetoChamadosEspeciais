# v0.35 — Automações operacionais (TESTES)

- Migração 20261202175631_sp35_027_automacoes_operacionais aplicada no projeto de testes. pg_cron ativo com job sellerpro-sp35-automacoes (`*/30 * * * *`), independente do navegador. Resumo único por dia útil a partir das 08h America/Sao_Paulo; execução atrasada registra o horário real, sem inventar resumos perdidos. Alertas em dias corridos, utilizando as mesmas chaves/regras da v0.34. Histórico sem exclusão automática.
- Dashboard com indicadores atuais e retrato diário; checklist derivado do banco, sem atribuições nem prioridades. Diagnósticos de possíveis inconsistências são somente leitura. Ausência de MCID pode ser legítima.
- Biblioteca com 3 modelos iniciais, criação/edição/desativação administrativa e auditoria sem copiar texto de mensagem para o log. Variáveis preenchidas a partir do caso, campos ausentes explicitados. Copiar não envia ou registra mensagens.
- Saúde do sistema registra resultados de execução, última execução bem-sucedida e SQLSTATE de falhas. Histórico persistente integrado à central de notificações e leitura existente; estado atual calculado pela v0.34.
- 23 asserções SQL aprovadas em transação revertida (segurança, idempotência, leitura, encerramento e auditoria). Execução manual inicial real gerou o resumo e 6 alertas. Teste autenticado no navegador e observação da próxima execução agendada ainda necessários. Produção e Apps Script não alterados.

## Revisão de interface v0.35-r3

Menu agrupado em Conferência e Administração, com expansão independente. Dashboard sem resumo operacional duplicado. Resumo das 08h, histórico, checklist e indicadores concentrados em Gestão operacional; Automações mantém modelos e diagnósticos administrativos. Saúde mantém histórico técnico. Permissões e rotinas de banco inalteradas.

## Revisão v0.35-r4

Notificações novas e lidas com paginação independente, leitura individual explícita e contagem unificada no sino. Alertas registrados permanecem novos mesmo após resolução da pendência; abertura do caso não marca leitura. Captura de alertas ativos na consulta complementa o cron. Migração 20261203113119 aplicada somente ao ambiente de testes. Checklist abre e rola para a fila filtrada de conferências ou cobranças, limpando a busca anterior. Sem mudança nos prazos ou agendamentos.

## Revisão v0.35-r5

Fila de acompanhamento diário exibe todos os números de tickets Zendesk por chamado, mais recente primeiro, com abertura dos detalhes. Busca por ticket completo ou parcial, com ou sem #. Chamados sem ticket permanecem visíveis. Migração 20261203120008 aplicada em testes; sem alterações nas regras operacionais.

## Revisão v0.35-r6

Os números Zendesk na fila operacional usam o mesmo gerador de links do Dashboard e de Casos e tickets: URL HTTPS cadastrada ou endereço Zendesk padrão, em nova aba com noopener/noreferrer. O título do chamado continua abrindo a ficha interna. Sem mudanças no banco.
