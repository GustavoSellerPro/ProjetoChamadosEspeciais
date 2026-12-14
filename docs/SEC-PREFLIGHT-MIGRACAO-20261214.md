# Preflight da migração v0.40-SEC — 14/12/2026

Estado: planejamento, não autorizado para aplicação em produção. Consultas de metadados somente leitura. Nenhum dado pessoal, segredo, valor de configuração ou registro operacional foi copiado.

## Resultado da comparação
- DEV e PROD: 27 tabelas públicas, todas com RLS, 91 políticas com definições comparadas iguais, nomes/tipos/nulabilidade das colunas coincidentes por tabela, 18 gatilhos comuns com definições e estado iguais. A ordem física das colunas não é critério de migração.
- Funções public/private: 66 DEV e 62 PROD. Quatro adicionais em DEV: public.set_chamado_atualizado_em, public.rls_auto_enable, public.sp40_mfa_session_ok, private.sp40_mfa_session_ok. As primeiras duas não devem ser copiadas automaticamente. rls_auto_enable está vinculada ao event trigger ensure_rls presente somente no DEV.
- Sete funções comuns com definição diferente: private.usuario_autenticado_ativo, private.usuario_ativo, private.dashboard_admin, private.eh_admin, private.dashboard_status_leitura, private.forms_auto_gatilho, private.forms_auto_vincular. Separar MFA (cinco) e Forms (duas) em mudanças independentes. Comparar corpo completo e dependências antes de preparar SQL aplicável.
- Há diferenças textuais de ACL, mas permissões efetivas EXECUTE para anon/authenticated/service_role coincidem nas funções comuns comparadas. Não executar concessões ou revogações em massa.
- DEV possui private.sp40_forms_sources sem registros; PROD não possui essa tabela. Necessita homologação com fonte sintética dedicada, sem alterar os gatilhos reais. Não habilitar nenhuma fonte automaticamente.
- DEV não possui extensão pg_cron. PROD possui dois jobs cadastrados e zero ativos no momento da consulta. Investigar histórico e finalidade antes de qualquer ativação; não inferir que todas as automações estão paradas.

## Sequência de corte proposta (não executar ainda)
1. Finalizar testes com conta descartável DEV: usuário comum, primeiro acesso, recuperação por e-mail, MFA e contingência; CRUD somente sobre registros fictícios e sem remoção de fatores verificados de contas existentes.
2. Homologar Forms com fonte sintética separada, verificar deduplicação, reprocessamento e jobs. Não alterar integração atual.
3. Fazer backup lógico criptografado de PROD fora do Git, incluir Auth, Storage quando aplicável e dependências externas; validar restauração isolada local. Sem cópia de dados reais para DEV. Confirmar responsáveis e janela.
4. Revisar candidato mfa-candidato-rollback.sql e preparar delta restrito, com preflight, limites de bloqueio, pós-condições, ensaio e rollback. Não remover ROLLBACK do candidato diretamente. Tratar Forms separadamente para preservar entradas reais.
5. Preparar versões PROD das funções administrativas com checagem de projeto, origem e identidade; sem implantar até aprovação. Validar compatibilidade temporária com a origem atual antes de restringir CORS. Não substituir receber-formulario sem plano de reconciliação.
6. Autorizar explicitamente corte, mudanças que afetem acessos, revogações ou alteração de visibilidade GitHub. Confirmar plano gratuito, backup e retorno. Publicar somente artefato allowlist e validar com contas autorizadas. Preservar sistema legado até aceite.

## Critérios de parada
Divergência de schema/ACL, falha de backup ou restauração, falha de MFA/recuperação, inconsistência de Forms, efeito inesperado em acesso ou job. Não aplicar mudança em PROD sob essas condições. Este documento é planejamento, não uma migração executável nem certificação LGPD.
