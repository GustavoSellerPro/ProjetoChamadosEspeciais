# Migrações

O banco de dados já foi criado diretamente no SQL Editor. O arquivo `002-primeiro-acesso.sql` registra uma etapa executada anteriormente: NÃO reexecute automaticamente.
Antes de automatizar deploys do banco, reconcilie o esquema real do projeto com migrações versionadas através do Supabase CLI.
Não foi incluído um arquivo inicial completo fiel às modificações feitas diretamente no painel.

## v0.38
Migrações recentes reconciliadas com o projeto de testes. A migração 20261204120322_sp38_035_politicas_acesso.sql foi executada exclusivamente em testes. O baseline antigo ainda precisa ser reconciliado via dump/schema da produção; não aplicar a pasta inteira automaticamente.
