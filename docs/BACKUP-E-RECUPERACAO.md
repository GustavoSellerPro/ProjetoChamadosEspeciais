# Backup e restauração — procedimento obrigatório antes da produção
Não executar comandos no banco real nesta etapa. O projeto está no plano Free. Código Git, histórico SQL e cópia das Edge Functions não são backup de dados.
## Preparação
- Usar uma estação confiável com Supabase CLI estável, PostgreSQL client compatível e armazenamento criptografado, fora do Git. Verificar `supabase --version` e `supabase db dump --help`; CLI v3 exige revisar opções remotas. Obter conexão pelo Dashboard Connect usando canal privado (preferir pooler de sessão se necessário), nunca postar URI/senha no chat.
- Criar pasta privada para cada backup, restringir permissões. Revisar objetos Auth, Storage, roles, extensões, funções, dados e migrations; backups lógicos padrão podem não incluir schemas gerenciados. Usar instruções atuais de backup/restauração Supabase.
- Exportar roles, schema e dados usando a conexão explicitamente apontada para produção após autorização, conferir códigos de saída e conteúdo. Exportar Storage separadamente se houver objetos; arquivos Google Drive e permissões são separados. Guardar código das Edge Functions e lista de nomes de segredos (valores em cofre, não no dump).
- Exemplo de comandos, somente após validar ajuda e projeto: `supabase db dump --db-url "$DATABASE_URL" -f roles.sql --role-only`; `supabase db dump --db-url "$DATABASE_URL" -f schema.sql`; `supabase db dump --db-url "$DATABASE_URL" -f data.sql --data-only --use-copy`. Seguir guia oficial para Auth/Storage e schemas adicionais. Não colar URI na linha de comando compartilhada/histórico. Criar hashes SHA-256, guardar manifesto de contagens e hora, proteger credenciais.
## Verificação
- Confirmar tamanho, hashes, schema e quantidade de registros; restaurar em instância isolada e autorizada (nunca em produção).
- Comparar contagens, constraints, FK, RLS, funções, Auth/Storage e processos de entrada. Verificar acesso de admin, usuário e anon. Registrar responsável, data e resultado, sem dados pessoais no Git.
- Um backup só é validado quando a restauração foi ensaiada. Se o plano não permitir criar ambiente isolado, usar instância local autorizada e revisar diferenças com os serviços gerenciados. Não contratar recursos sem aprovação.
## Retenção
- Definir periodicidade e retenção conforme necessidade e LGPD; criptografar backup e limitar acesso. Planejar recuperação e preservar registros após o último snapshot.
Guia oficial: https://supabase.com/docs/guides/platform/backups
