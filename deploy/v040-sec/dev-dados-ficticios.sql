-- Aplicar somente no DEV autorizado, em transação. Não usar na produção.
BEGIN;
-- DEV somente; nenhum dado real ou contato utilizável.
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='30s';
DO $seed$
DECLARE
 p1 uuid; p2 uuid; p3 uuid; l1 uuid; l2 uuid; l3 uuid; cat uuid; subcat uuid;
 c1 uuid; c2 uuid; c3 uuid; c4 uuid; t1 uuid; t2 uuid; t3 uuid; t4 uuid;
BEGIN
 IF (SELECT count(*) FROM pg_tables WHERE schemaname='public')<>27
 OR to_regclass('private.sp40_forms_sources') IS NULL THEN RAISE EXCEPTION 'DEV v040 esperado'; END IF;
 IF (SELECT count(*) FROM auth.users)<>2 OR (SELECT count(*) FROM public.usuarios)<>2
 OR EXISTS(SELECT 1 FROM private.sp40_forms_sources)
 OR EXISTS(SELECT 1 FROM public.sellers) OR EXISTS(SELECT 1 FROM public.lojas_amazon)
 OR EXISTS(SELECT 1 FROM public.chamados) OR EXISTS(SELECT 1 FROM public.tickets_zendesk)
 OR EXISTS(SELECT 1 FROM public.entradas_forms) OR EXISTS(SELECT 1 FROM public.categorias_amazon) THEN RAISE EXCEPTION 'DEV não está vazio; não duplicar dados'; END IF;
 INSERT INTO public.categorias_amazon(nome,ordem) VALUES ('[DEV] Categoria simulada',1) RETURNING id INTO cat;
 INSERT INTO public.categorias_amazon(nome,parent_id,ordem) VALUES ('[DEV] Subcategoria simulada',cat,1) RETURNING id INTO subcat;
 INSERT INTO public.sellers(nome,email) VALUES ('[DEV] Pessoa fictícia A','pessoa-a@example.invalid') RETURNING id INTO p1;
 INSERT INTO public.sellers(nome,email) VALUES ('[DEV] Pessoa fictícia B','pessoa-b@example.invalid') RETURNING id INTO p2;
 INSERT INTO public.sellers(nome,email) VALUES ('[DEV] Pessoa fictícia C','pessoa-c@example.invalid') RETURNING id INTO p3;
 INSERT INTO public.lojas_amazon(seller_id,mcid,nome_loja,situacao_conta) VALUES (p1,'DEVTESTMCID001','[DEV] Loja fictícia A','Conta ativa') RETURNING id INTO l1;
 INSERT INTO public.lojas_amazon(seller_id,mcid,nome_loja,situacao_conta) VALUES (p2,'DEVTESTMCID002','[DEV] Loja fictícia B','Criação em andamento') RETURNING id INTO l2;
 INSERT INTO public.lojas_amazon(seller_id,mcid,nome_loja,situacao_conta) VALUES (p3,'DEVTESTMCID003','[DEV] Loja fictícia C','Conta não criada') RETURNING id INTO l3;
 INSERT INTO public.chamados(seller_id,loja_id,titulo,resumo,categoria_id,status,criado_em,importante_reuniao) VALUES (p1,l1,'[DEV] Caso em análise','Simulação sem dados reais',subcat,'Aguardando Amazon',now()-interval '10 days',true) RETURNING id INTO c1;
 INSERT INTO public.chamados(seller_id,loja_id,titulo,resumo,categoria_id,status,criado_em) VALUES (p2,l2,'[DEV] Caso aguardando seller','Simulação sem dados reais',subcat,'Pendente Seller',now()-interval '3 days') RETURNING id INTO c2;
 INSERT INTO public.chamados(seller_id,loja_id,titulo,resumo,categoria_id,status,criado_em,finalizado_em,motivo_encerramento) VALUES (p1,l1,'[DEV] Caso encerrado','Simulação sem dados reais',subcat,'Finalizado',now()-interval '15 days',now()-interval '1 day','Encerramento fictício') RETURNING id INTO c3;
 INSERT INTO public.chamados(seller_id,loja_id,titulo,resumo,categoria_id,status,criado_em,finalizado_em,motivo_encerramento) VALUES (p3,l3,'[DEV] Caso desistência','Simulação sem dados reais',subcat,'Desistência',now()-interval '7 days',now()-interval '1 day','Desistência fictícia') RETURNING id INTO c4;
 INSERT INTO public.tickets_zendesk(chamado_id,ticket_id) VALUES (c1,'DEV-0001') RETURNING id INTO t1;
 INSERT INTO public.tickets_zendesk(chamado_id,ticket_id,ticket_anterior_id,motivo_vinculo) VALUES (c1,'DEV-0002',t1,'Vínculo simulado') RETURNING id INTO t2;
 INSERT INTO public.tickets_zendesk(chamado_id,ticket_id) VALUES (c2,'DEV-0003') RETURNING id INTO t3;
 INSERT INTO public.tickets_zendesk(chamado_id,ticket_id) VALUES (c3,'DEV-0004') RETURNING id INTO t4;
 INSERT INTO public.tratativas(chamado_id,ticket_zendesk_id,autor_tipo,mensagem) VALUES
 (c1,t1,'Seller Pro','[DEV] Tratativa simulada inicial'),(c1,t2,'Amazon','[DEV] Retorno simulado'),
 (c2,t3,'Seller Pro','[DEV] Solicitação fictícia de informação'),(c3,t4,'Amazon','[DEV] Retorno fictício de encerramento');
 INSERT INTO public.entradas_forms(origem_id,origem_tipo,nome,mcid,resumo,respostas,status,resposta_em) VALUES
 ('gsheet:DEV_SYNTHETIC_DISABLED_001:0:1','novo','[DEV] Pessoa de formulário fictício','DEVTESTMCID004','[DEV] Solicitação de teste','{"Origem":"SINTETICA"}','pendente',now()),
 ('gsheet:DEV_SYNTHETIC_DISABLED_002:0:1','historico','[DEV] Histórico fictício',NULL,'[DEV] Histórico de teste','{"Origem":"SINTETICA"}','arquivado',now()-interval '30 days');
 INSERT INTO public.entradas_forms(origem_id,origem_tipo,nome,resumo,respostas,status,seller_id,loja_id,chamado_id,processado_em,cadastro_status,resposta_em) VALUES
 ('gsheet:DEV_SYNTHETIC_DISABLED_001:0:2','novo','[DEV] Formulário já processado','[DEV] Vínculo simulado','{"Origem":"SINTETICA"}','processado',p1,l1,c1,now(),'manual',now()-interval '1 day');
 IF (SELECT count(*) FROM public.sellers)<>3 OR (SELECT count(*) FROM public.lojas_amazon)<>3 OR (SELECT count(*) FROM public.chamados)<>4 OR (SELECT count(*) FROM public.tickets_zendesk)<>4 OR (SELECT count(*) FROM public.tratativas)<>4 OR (SELECT count(*) FROM public.entradas_forms)<>3 OR (SELECT count(*) FROM auth.users)<>2 THEN RAISE EXCEPTION 'Fixtures divergentes'; END IF;
END $seed$;
CREATE POLICY sp40_forms_sources_deny_clients ON private.sp40_forms_sources AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
COMMIT;
