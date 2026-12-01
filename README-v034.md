# v0.34 — Gestão operacional (TESTES)

- Conferência compartilhada por chamado/dia útil no fuso America/Sao_Paulo. Feriados nacionais fixos e Sexta-feira da Paixão; datas estaduais, municipais e pontos facultativos configuráveis no calendário. Sem atribuição de responsáveis nem prioridades.
- Cobrança em cinco dias corridos pela data local da última comunicação registrada (Seller Pro ou Amazon), considerando também datas explícitas dos tickets. Sem comunicação usa abertura/ticket ou reabertura como referência. Apenas Aguardando Amazon. Conferir e editar título não reiniciam o prazo.
- Antiguidade de 30 dias desde a abertura original, leitura individual de alerta por ciclo de abertura/reabertura. Alertas ativos calculados durante uso do sistema e atualizados a cada 60 segundos. Não há envio externo nem cron.
- Produtividade por tratativas registradas como Seller Pro e autoria, sem contar respostas da Amazon ou conferências. Não comprova envio externo. Histórico sem autoria permanece desconhecido.
- Migração 20261201140201 aplicada apenas em testes. RLS/RPC administrativas; usuário comum mantém acesso anterior. Exclusão explícita de caso remove suas conferências associadas, preservando proteções anteriores de vínculos de negócio. Nenhum dado histórico inventado.
- 25 asserções SQL transacionais de fluxo, segurança e rollback aprovadas; validação visual autenticada pendente.
