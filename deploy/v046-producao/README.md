# Publicação de produção v0.46

- Projeto Supabase de produção: qpczaqrnxjncetotuhwl (nome antigo contém Teste). DEV: sshhyqywxwpijsosxdvz. Não copiar dados entre eles.
- Projeto Cloudflare de produção: sellerpro-chamados-prod. Branch main, build estático exclusivamente dist. Publicações automáticas desativadas.
- protecao.sql: delta de funções e gatilho de proteção de funcionários baseado no DEV existente. Ensaio e retorno em transação ROLLBACK realizados em 17/12/2026; sem alteração de registros operacionais. rollback-protecao.sql preserva definições anteriores. A cópia das funções Edge em rollback-edge preserva a versão anterior de cada função administrativa. Esses arquivos são recuperação da configuração alterada, não backup de dados.
- As funções em edge/ validam projeto, sessão, MFA e perfil. Preservam monitoramento e aceitam a origem HTTPS de produção e temporariamente a origem legada. DEV e localhost não são aceitos por essas funções de produção.
- Não substituir receber-formulario, não migrar fontes de formulários, não alterar cron, não redefinir senhas ou fatores nem copiar registros. Verificar redirects de recuperação, login e permissões após a publicação.
