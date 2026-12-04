-- v0.39 reformulada. SOMENTE LEITURA. Projeto atual de testes.
-- Rodar no SQL Editor como postgres; exportar resultado completo para arquivo local privado.
-- 27 linhas, uma por tabela. Dados pessoais: não publicar, não enviar para Git/chat.
-- entradas_forms: somente novos ou vinculados (históricos desvinculados permanecem intactos).
-- Não é backup de Auth, schema, Storage, cron ou desastre do projeto; nenhum desses será excluído.
WITH exportacao AS (
SELECT 'anexos'::text AS tabela, count(*) AS quantidade, coalesce(jsonb_agg(to_jsonb(r) ORDER BY to_jsonb(r)::text),'[]'::jsonb) AS registros FROM public.anexos r
UNION ALL
SELECT 'anexos_chamados'::text AS tabela, count(*) AS quantidade, coalesce(jsonb_agg(to_jsonb(r) ORDER BY to_jsonb(r)::text),'[]'::jsonb) AS registros FROM public.anexos_chamados r
UNION ALL
SELECT 'atividades'::text AS tabela, count(*) AS quantidade, coalesce(jsonb_agg(to_jsonb(r) ORDER BY to_jsonb(r)::text),'[]'::jsonb) AS registros FROM public.atividades r
UNION ALL
SELECT 'categorias_amazon'::text AS tabela, count(*) AS quantidade, coalesce(jsonb_agg(to_jsonb(r) ORDER BY to_jsonb(r)::text),'[]'::jsonb) AS registros FROM public.categorias_amazon r
UNION ALL
SELECT 'chamados'::text AS tabela, count(*) AS quantidade, coalesce(jsonb_agg(to_jsonb(r) ORDER BY to_jsonb(r)::text),'[]'::jsonb) AS registros FROM public.chamados r
UNION ALL
SELECT 'entradas_forms'::text AS tabela, count(*) AS quantidade, coalesce(jsonb_agg(to_jsonb(r) ORDER BY to_jsonb(r)::text),'[]'::jsonb) AS registros FROM public.entradas_forms r WHERE r.origem_tipo IS DISTINCT FROM 'historico' OR r.chamado_id IS NOT NULL OR r.seller_id IS NOT NULL OR r.loja_id IS NOT NULL
UNION ALL
SELECT 'eventos_sistema'::text AS tabela, count(*) AS quantidade, coalesce(jsonb_agg(to_jsonb(r) ORDER BY to_jsonb(r)::text),'[]'::jsonb) AS registros FROM public.eventos_sistema r
UNION ALL
SELECT 'formularios_recebidos'::text AS tabela, count(*) AS quantidade, coalesce(jsonb_agg(to_jsonb(r) ORDER BY to_jsonb(r)::text),'[]'::jsonb) AS registros FROM public.formularios_recebidos r
UNION ALL
SELECT 'historico_chamados'::text AS tabela, count(*) AS quantidade, coalesce(jsonb_agg(to_jsonb(r) ORDER BY to_jsonb(r)::text),'[]'::jsonb) AS registros FROM public.historico_chamados r
UNION ALL
SELECT 'lojas_amazon'::text AS tabela, count(*) AS quantidade, coalesce(jsonb_agg(to_jsonb(r) ORDER BY to_jsonb(r)::text),'[]'::jsonb) AS registros FROM public.lojas_amazon r
UNION ALL
SELECT 'mensagens'::text AS tabela, count(*) AS quantidade, coalesce(jsonb_agg(to_jsonb(r) ORDER BY to_jsonb(r)::text),'[]'::jsonb) AS registros FROM public.mensagens r
UNION ALL
SELECT 'registro_atividades'::text AS tabela, count(*) AS quantidade, coalesce(jsonb_agg(to_jsonb(r) ORDER BY to_jsonb(r)::text),'[]'::jsonb) AS registros FROM public.registro_atividades r
UNION ALL
SELECT 'sellers'::text AS tabela, count(*) AS quantidade, coalesce(jsonb_agg(to_jsonb(r) ORDER BY to_jsonb(r)::text),'[]'::jsonb) AS registros FROM public.sellers r
UNION ALL
SELECT 'sp34_conferencias'::text AS tabela, count(*) AS quantidade, coalesce(jsonb_agg(to_jsonb(r) ORDER BY to_jsonb(r)::text),'[]'::jsonb) AS registros FROM public.sp34_conferencias r
UNION ALL
SELECT 'sp34_feriados'::text AS tabela, count(*) AS quantidade, coalesce(jsonb_agg(to_jsonb(r) ORDER BY to_jsonb(r)::text),'[]'::jsonb) AS registros FROM public.sp34_feriados r
UNION ALL
SELECT 'sp34_leituras'::text AS tabela, count(*) AS quantidade, coalesce(jsonb_agg(to_jsonb(r) ORDER BY to_jsonb(r)::text),'[]'::jsonb) AS registros FROM public.sp34_leituras r
UNION ALL
SELECT 'sp35_alertas'::text AS tabela, count(*) AS quantidade, coalesce(jsonb_agg(to_jsonb(r) ORDER BY to_jsonb(r)::text),'[]'::jsonb) AS registros FROM public.sp35_alertas r
UNION ALL
SELECT 'sp35_execucoes'::text AS tabela, count(*) AS quantidade, coalesce(jsonb_agg(to_jsonb(r) ORDER BY to_jsonb(r)::text),'[]'::jsonb) AS registros FROM public.sp35_execucoes r
UNION ALL
SELECT 'sp35_modelos'::text AS tabela, count(*) AS quantidade, coalesce(jsonb_agg(to_jsonb(r) ORDER BY to_jsonb(r)::text),'[]'::jsonb) AS registros FROM public.sp35_modelos r
UNION ALL
SELECT 'sp35_resumos'::text AS tabela, count(*) AS quantidade, coalesce(jsonb_agg(to_jsonb(r) ORDER BY to_jsonb(r)::text),'[]'::jsonb) AS registros FROM public.sp35_resumos r
UNION ALL
SELECT 'sp36_retrato_casos'::text AS tabela, count(*) AS quantidade, coalesce(jsonb_agg(to_jsonb(r) ORDER BY to_jsonb(r)::text),'[]'::jsonb) AS registros FROM public.sp36_retrato_casos r
UNION ALL
SELECT 'sp36_retrato_cobertura'::text AS tabela, count(*) AS quantidade, coalesce(jsonb_agg(to_jsonb(r) ORDER BY to_jsonb(r)::text),'[]'::jsonb) AS registros FROM public.sp36_retrato_cobertura r
UNION ALL
SELECT 'sp36_retratos_diarios'::text AS tabela, count(*) AS quantidade, coalesce(jsonb_agg(to_jsonb(r) ORDER BY to_jsonb(r)::text),'[]'::jsonb) AS registros FROM public.sp36_retratos_diarios r
UNION ALL
SELECT 'sp37_reunioes'::text AS tabela, count(*) AS quantidade, coalesce(jsonb_agg(to_jsonb(r) ORDER BY to_jsonb(r)::text),'[]'::jsonb) AS registros FROM public.sp37_reunioes r
UNION ALL
SELECT 'tickets_zendesk'::text AS tabela, count(*) AS quantidade, coalesce(jsonb_agg(to_jsonb(r) ORDER BY to_jsonb(r)::text),'[]'::jsonb) AS registros FROM public.tickets_zendesk r
UNION ALL
SELECT 'tratativas'::text AS tabela, count(*) AS quantidade, coalesce(jsonb_agg(to_jsonb(r) ORDER BY to_jsonb(r)::text),'[]'::jsonb) AS registros FROM public.tratativas r
UNION ALL
SELECT 'usuarios'::text AS tabela, count(*) AS quantidade, coalesce(jsonb_agg(to_jsonb(r) ORDER BY to_jsonb(r)::text),'[]'::jsonb) AS registros FROM public.usuarios r
), verificado AS (SELECT tabela, quantidade, registros, encode(sha256(convert_to(registros::text,'UTF8')),'hex') AS sha256 FROM exportacao)
SELECT tabela, quantidade, sha256, registros::text AS registros FROM verificado ORDER BY tabela;
