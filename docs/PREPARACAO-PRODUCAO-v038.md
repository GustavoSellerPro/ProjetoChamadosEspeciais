# v0.38 — Preparação para produção (homologação)
**Não é lançamento.** Branch main preserva a v0.37-r4a; dev usa exclusivamente o Supabase de testes. Não há autorização para aplicar migrações em produção, mudar compartilhamentos/Forms, importar dados ou ativar o site oficial.
## Evidências desta revisão
- Ponto de recuperação de código: `backup/v0.37-r4a-antes-v0.38` (e859fe876ff2e37de6d51787fa598192da04da0c). Os 15 arquivos SQL de migrações recentes coincidem com o histórico do banco de testes; a migração 035 corrige políticas redundantes sem alterar o modelo de acesso.
- 27 tabelas públicas com RLS, 28 RPCs públicas sem EXECUTE para anon e sem SECURITY DEFINER em public. 103 verificações SQL aprovadas (25 asserções de fluxo, 25 leituras administrativas, 26 restrições de usuário comum, 27 bloqueios anon), incluindo primeiro acesso, desativação e rollback. Dois avisos de desempenho eliminados; proteção de senha vazada indisponível no plano Free.
- Quatro Edge Functions testadas por inspeção: 8 arquivos do deploy coincidem com Git, autorização de usuário/segredo validada no código, sem chaves privilegiadas literais detectadas. Teste autenticado de login/recuperação e CORS permanece necessário.
- Cron: agendamentos de 30 min ativos, execuções bem-sucedidas e resumo de 08h confirmado. Heartbeat Apps Script confirmado nos eventos. Não foi alterado gatilho instalado.
- 12 verificações agregadas de integridade do banco de testes sem inconsistências detectadas. Não equivale a inventário dos dados reais.
## Bloqueios de lançamento
1. Produção: leitura SQL e histórico de migrações retornaram autenticação PostgreSQL 28P01; advisors indisponíveis por hibernação. Confirmar projeto ativo e acesso no Dashboard. Não redefinir a senha sem revisar dependências. Os metadados retornam apenas duas Edge Functions ativas, portanto não presumir paridade.
2. Plano Free: não há backup gerenciado disponível para download; criar backup lógico criptografado fora do Git, verificar e ensaiar restauração isolada antes de migração. Não copiar registros do banco de testes.
3. Planilhas vinculadas: metadados indicam compartilhamento por link com edição; restringir a usuários explicitamente autorizados antes de lançamento. Não alterar compartilhamento sem anuência.
4. Hosting: origem HTTPS de produção distinta da origem de testes, por exemplo subdomínio próprio/host separado. Caminhos diferentes no mesmo github.io não isolam origens. Repositório público não pode conter dados reais, segredos, exports ou backups.
5. Baseline: as migrações antigas documentam etapas feitas manualmente; não existe dump inicial completo. Reconciliar esquema e histórico de produção antes de aplicar qualquer SQL. Não executar cegamente a pasta de migrações.
6. Confirmar propriedades, gatilhos, URLs de recuperação, usuários e segredos no painel; não transportar credenciais entre projetos. O fluxo oficial permanece inalterado.
## Publicação
A versão de homologação tem guard de configuração (URL do projeto, tipo do build, origem e caminho; local explicitamente permitido só em testes). Bloqueia conexão incompatível antes de criar cliente; não é barreira contra cliente malicioso. O modelo `deploy/config.production.example.js` está desativado. Para v1.00, só após aprovação, construir artefato apenas com index.html, CSS, JS e assets; ajustar meta sellerpro-environment, título, banner, config e URLs oficiais; configurar chave pública do projeto correto. Não publicar SQL, docs, Apps Script ou backup no site de produção. Testar as duas origens. Publicar em repositório/host separado conforme decisão do proprietário.
## Ordem de lançamento (somente após autorização específica)
1. Restaurar acesso SQL e inventariar schema/contagens/relacionamentos sem dados pessoais em logs ou Git.
2. Criar backup validado e janela de mudança; congelar alterações durante snapshot. Proteger backup de Auth, banco e arquivos/links externos. Confirmar plano e capacidade do banco.
3. Ensaiar atualização a partir de cópia isolada do schema de produção. Aplicar apenas migrações ausentes reconciliadas e dependências; validar dados e permissões. Não usar test DB como fonte de dados reais.
4. Preparar quatro Edge Functions no ambiente de produção (código revisado) e segredos exclusivos. Verificar CORS da nova origem, URLs Site/Redirect Auth, reset de senha, primeiro login, usuários e rate limits. Não ativar job até a janela de corte. Revisar constantes de origem das planilhas na Edge e SQL de cadastro automático.
5. Configurar site oficial em origem separada, primeiro em estado não publicado, e validar conta admin e usuário comum. Nenhum segredo no frontend. Remover qualquer link público de planilha sem acesso restrito.
6. Registrar último ID recebido no webhook e timestamp de corte; suspender gatilho de envio pelo menor tempo possível sem interromper a coleta do Forms, manter respostas no Sheets; atualizar propriedades para o novo projeto com segredo exclusivo e habilitação explícita. Validar uma resposta de teste autorizada, reconciliar o intervalo de corte sem duplicar, reinstalar/confirmar gatilhos e heartbeat. Não executar importação histórica automaticamente.
7. Ativar cron no ambiente oficial uma única vez (nomes, timezone e frequência); verificar primeiro resumo e retrato, notificação e logs.
8. Após testes e aprovação final, publicar versão v1.00. Preservar homologação e backup. Monitorar.
## Recuperação
Código: voltar ao commit homologado por nova publicação, não force-push. Banco: parar ingressos e cron afetados, preservar registros novos antes de recuperação, avaliar correção progressiva vs restauração. Nunca restaurar backup antigo sobre produção sem comparar e preservar registros criados após o backup.
## Referências
- https://supabase.com/docs/guides/platform/backups
- https://supabase.com/docs/guides/deployment/going-into-prod
- https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages
