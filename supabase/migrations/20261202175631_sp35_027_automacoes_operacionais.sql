SET LOCAL lock_timeout='5s';
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE TABLE public.sp35_resumos (
 dia date PRIMARY KEY, gerado_em timestamptz NOT NULL DEFAULT clock_timestamp(),
 indicadores jsonb NOT NULL CHECK(jsonb_typeof(indicadores)='object')
);
CREATE TABLE public.sp35_execucoes (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, iniciado_em timestamptz NOT NULL,
 concluido_em timestamptz NOT NULL DEFAULT clock_timestamp(),
 estado text NOT NULL CHECK(estado IN ('sucesso','erro','ignorado')),
 resumo_gerado boolean NOT NULL DEFAULT false, alertas_ativos integer NOT NULL DEFAULT 0,
 novos_alertas integer NOT NULL DEFAULT 0, codigo_erro text CHECK(codigo_erro IS NULL OR codigo_erro ~ '^[A-Z0-9]{5}$')
);
CREATE TABLE public.sp35_alertas (
 chave text PRIMARY KEY CHECK(length(chave) BETWEEN 1 AND 200),
 tipo text NOT NULL CHECK(tipo IN ('idade','cobranca','conferencia')),
 chamado_id uuid REFERENCES public.chamados(id) ON DELETE SET NULL,
 detectado_em timestamptz NOT NULL DEFAULT clock_timestamp(),
 ultimo_visto_em timestamptz NOT NULL DEFAULT clock_timestamp(),
 encerrado_em timestamptz
);
CREATE TABLE public.sp35_modelos (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 nome text NOT NULL CHECK(length(btrim(nome)) BETWEEN 1 AND 120),
 destino text NOT NULL CHECK(destino IN ('Amazon','Seller')),
 corpo text NOT NULL CHECK(length(btrim(corpo)) BETWEEN 1 AND 8000),
 ativo boolean NOT NULL DEFAULT true,
 criado_em timestamptz NOT NULL DEFAULT clock_timestamp(),
 atualizado_em timestamptz NOT NULL DEFAULT clock_timestamp(),
 atualizado_por uuid REFERENCES public.usuarios(id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX sp35_modelos_nome ON public.sp35_modelos(lower(btrim(nome)));
CREATE INDEX sp35_execucoes_data ON public.sp35_execucoes(iniciado_em DESC,id DESC);
CREATE INDEX sp35_alertas_data ON public.sp35_alertas(detectado_em DESC,chave);
ALTER TABLE public.sp35_resumos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sp35_execucoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sp35_alertas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sp35_modelos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sp35_resumos,public.sp35_execucoes,public.sp35_alertas,public.sp35_modelos FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.sp35_resumos,public.sp35_execucoes,public.sp35_alertas,public.sp35_modelos TO authenticated;
GRANT INSERT(nome,destino,corpo,ativo),UPDATE(nome,destino,corpo,ativo) ON public.sp35_modelos TO authenticated;
CREATE POLICY sp35_resumos_admin ON public.sp35_resumos FOR SELECT TO authenticated USING ((SELECT private.dashboard_admin()));
CREATE POLICY sp35_execucoes_admin ON public.sp35_execucoes FOR SELECT TO authenticated USING ((SELECT private.dashboard_admin()));
CREATE POLICY sp35_alertas_admin ON public.sp35_alertas FOR SELECT TO authenticated USING ((SELECT private.dashboard_admin()));
CREATE POLICY sp35_modelos_admin ON public.sp35_modelos FOR SELECT TO authenticated USING ((SELECT private.dashboard_admin()));
CREATE POLICY sp35_modelos_criar ON public.sp35_modelos FOR INSERT TO authenticated WITH CHECK ((SELECT private.dashboard_admin()));
CREATE POLICY sp35_modelos_editar ON public.sp35_modelos FOR UPDATE TO authenticated USING ((SELECT private.dashboard_admin())) WITH CHECK ((SELECT private.dashboard_admin()));
CREATE FUNCTION private.sp35_modelo_audit() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 NEW.atualizado_em:=clock_timestamp(); NEW.atualizado_por:=auth.uid();
 INSERT INTO public.registro_atividades(ator_id,origem,tabela,registro_id,acao,campos,anterior,atual)
 VALUES(auth.uid(),CASE WHEN auth.uid() IS NULL THEN 'sql_ou_sistema' ELSE 'usuario' END,'sp35_modelos',NEW.id::text,TG_OP,
 ARRAY['nome','destino','corpo','ativo'],CASE WHEN TG_OP='UPDATE' THEN jsonb_build_object('ativo',OLD.ativo,'destino',OLD.destino) ELSE '{}'::jsonb END,jsonb_build_object('ativo',NEW.ativo,'destino',NEW.destino));
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.sp35_modelo_audit() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER sp35_modelo_audit BEFORE INSERT OR UPDATE ON public.sp35_modelos FOR EACH ROW EXECUTE FUNCTION private.sp35_modelo_audit();
INSERT INTO public.sp35_modelos(nome,destino,corpo) VALUES
('Cobrança à Amazon','Amazon',E'Olá, equipe Amazon.\n\nGostaríamos de solicitar uma atualização referente ao ticket {{ticket}}, relacionado ao MCID {{mcid}}. Nossa última comunicação registrada foi em {{ultima_comunicacao}}.\n\nPoderiam, por gentileza, verificar o andamento e nos fornecer um posicionamento?\n\nAtenciosamente,\nEquipe Seller Pro'),
('Solicitação ao seller','Seller',E'Olá, {{seller}}! Tudo bem?\n\nEstamos acompanhando sua solicitação e precisamos de algumas informações adicionais para prosseguir.\n\n[Descrever as informações necessárias]\n\nEquipe Seller Pro'),
('Atualização ao seller','Seller',E'Olá, {{seller}}! Tudo bem?\n\nSeu chamado permanece em acompanhamento. Nossa equipe continua monitorando o caso e realizando as cobranças necessárias. Assim que houver novidades, entraremos em contato.\n\nEquipe Seller Pro');
CREATE VIEW private.sp35_alertas_atuais WITH (security_invoker=true) AS
 SELECT 'idade:'||id||':'||extract(epoch FROM ciclo)::text chave,'idade'::text tipo,id chamado_id FROM private.sp34_casos WHERE antigo
 UNION ALL SELECT 'cobranca:'||id||':'||proxima_cobranca::text,'cobranca',id FROM private.sp34_casos WHERE cobranca_pendente
 UNION ALL SELECT 'conferencia:'||(now() AT TIME ZONE 'America/Sao_Paulo')::date::text,'conferencia',NULL::uuid FROM private.sp34_casos WHERE conferencia_pendente HAVING count(*)>0;
REVOKE ALL ON private.sp35_alertas_atuais FROM PUBLIC,anon,authenticated;
GRANT SELECT ON private.sp35_alertas_atuais TO authenticated;
CREATE VIEW private.sp35_diagnosticos WITH (security_invoker=true) AS
 SELECT 'sem_ticket'::text tipo,c.id registro_id,'caso'::text destino,c.titulo descricao FROM private.sp34_casos c WHERE NOT EXISTS(SELECT 1 FROM public.tickets_zendesk t WHERE t.chamado_id=c.id)
 UNION ALL SELECT 'sem_tratativa',c.id,'caso',c.titulo FROM private.sp34_casos c WHERE c.ultima_tratativa IS NULL
 UNION ALL SELECT 'antigo',c.id,'caso',c.titulo FROM private.sp34_casos c WHERE antigo
 UNION ALL SELECT 'mcid_ausente',l.id,'loja',coalesce(l.nome_loja,'Loja sem nome') FROM public.lojas_amazon l WHERE nullif(btrim(l.mcid),'') IS NULL
 UNION ALL SELECT 'revisao_forms',f.id,'formulario','Formulário aguardando revisão' FROM public.entradas_forms f WHERE f.origem_tipo='novo' AND f.status='pendente' AND f.cadastro_status='revisao'
 UNION ALL SELECT 'email_duplicado',s.id,'pessoa',s.nome FROM public.sellers s JOIN (SELECT lower(btrim(email)) email FROM public.sellers WHERE nullif(btrim(email),'') IS NOT NULL GROUP BY 1 HAVING count(*)>1) d ON lower(btrim(s.email))=d.email
 UNION ALL SELECT 'mcid_duplicado',l.id,'loja',coalesce(l.nome_loja,'Loja sem nome') FROM public.lojas_amazon l JOIN (SELECT upper(btrim(mcid)) mcid FROM public.lojas_amazon WHERE nullif(btrim(mcid),'') IS NOT NULL GROUP BY 1 HAVING count(*)>1) d ON upper(btrim(l.mcid))=d.mcid;
REVOKE ALL ON private.sp35_diagnosticos FROM PUBLIC,anon,authenticated;
GRANT SELECT ON private.sp35_diagnosticos TO authenticated;
CREATE FUNCTION private.sp35_estado() RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 WITH c AS MATERIALIZED (SELECT * FROM private.sp34_casos),
 d AS (SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date hoje),
 f AS (SELECT count(*) FILTER(WHERE status='pendente') pendentes,count(*) FILTER(WHERE status='pendente' AND cadastro_status='revisao') revisao,count(*) FILTER(WHERE recebido_em>=d.hoje::timestamp AT TIME ZONE 'America/Sao_Paulo') recebidos FROM public.entradas_forms CROSS JOIN d WHERE origem_tipo='novo')
 SELECT jsonb_build_object('hoje',d.hoje,'dia_util',private.sp34_dia_util(d.hoje),
 'ativos',(SELECT count(*) FROM c),'conferidos',(SELECT count(*) FROM c WHERE conferido_hoje),'conferencias',(SELECT count(*) FROM c WHERE conferencia_pendente),'cobrancas',(SELECT count(*) FROM c WHERE cobranca_pendente),'antigos',(SELECT count(*) FROM c WHERE antigo),
 'novos_formularios',f.recebidos,'formularios_pendentes',f.pendentes,'revisao',f.revisao,
 'erros_24h',(SELECT count(*) FROM public.eventos_sistema WHERE nivel='erro' AND ocorrido_em>=now()-interval '24 hours'),
 'diagnosticos',(SELECT coalesce(jsonb_object_agg(tipo,total),'{}'::jsonb) FROM (SELECT tipo,count(*) total FROM private.sp35_diagnosticos GROUP BY tipo) g))
 FROM d CROSS JOIN f
$$;
REVOKE ALL ON FUNCTION private.sp35_estado() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.sp35_estado() TO authenticated;
-- Job exclusivo do banco; sem exposição via API e sem efeitos em tratativas, casos ou formulários.
CREATE FUNCTION private.sp35_executar() RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $$
DECLARE inicio timestamptz:=clock_timestamp(); localtime_ timestamp:=now() AT TIME ZONE 'America/Sao_Paulo'; s jsonb; n integer:=0; a integer:=0; r integer:=0; err text;
BEGIN
 IF NOT pg_try_advisory_xact_lock(hashtextextended('sellerpro-sp35-automacoes',0)) THEN
  INSERT INTO public.sp35_execucoes(iniciado_em,estado) VALUES(inicio,'ignorado');
  RETURN jsonb_build_object('estado','ignorado');
 END IF;
 BEGIN
  s:=private.sp35_estado();
  INSERT INTO public.sp35_alertas(chave,tipo,chamado_id)
   SELECT chave,tipo,chamado_id FROM private.sp35_alertas_atuais ON CONFLICT(chave) DO NOTHING;
  GET DIAGNOSTICS n=ROW_COUNT;
  UPDATE public.sp35_alertas x SET ultimo_visto_em=clock_timestamp(),encerrado_em=NULL FROM private.sp35_alertas_atuais a WHERE a.chave=x.chave;
  UPDATE public.sp35_alertas x SET encerrado_em=clock_timestamp() WHERE encerrado_em IS NULL AND NOT EXISTS(SELECT 1 FROM private.sp35_alertas_atuais a WHERE a.chave=x.chave);
  SELECT count(*) INTO a FROM public.sp35_alertas WHERE encerrado_em IS NULL;
  IF localtime_::time>=time '08:00' AND (s->>'dia_util')::boolean THEN
   INSERT INTO public.sp35_resumos(dia,indicadores) VALUES(localtime_::date,s) ON CONFLICT(dia) DO NOTHING;
   GET DIAGNOSTICS r=ROW_COUNT;
  END IF;
  INSERT INTO public.sp35_execucoes(iniciado_em,estado,resumo_gerado,alertas_ativos,novos_alertas) VALUES(inicio,'sucesso',r=1,a,n);
  RETURN jsonb_build_object('estado','sucesso','resumo_gerado',r=1,'novos_alertas',n,'alertas_ativos',a);
 EXCEPTION WHEN OTHERS THEN
  err:=SQLSTATE;
  INSERT INTO public.sp35_execucoes(iniciado_em,estado,codigo_erro) VALUES(inicio,'erro',err);
  RETURN jsonb_build_object('estado','erro','codigo',err);
 END;
END $$;
REVOKE ALL ON FUNCTION private.sp35_executar() FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.sp35_painel() RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE s jsonb; d date;
BEGIN
 IF NOT (SELECT private.dashboard_admin()) THEN RAISE EXCEPTION 'Acesso administrativo necessário' USING ERRCODE='42501'; END IF;
 s:=private.sp35_estado();d:=(s->>'hoje')::date;
 RETURN jsonb_build_object('atual',s,'resumo',(SELECT to_jsonb(r) FROM public.sp35_resumos r WHERE r.dia=d),
 'resumos',(SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY dia DESC),'[]'::jsonb) FROM (SELECT * FROM public.sp35_resumos ORDER BY dia DESC LIMIT 14) r),
 'execucoes',(SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY iniciado_em DESC,id DESC),'[]'::jsonb) FROM (SELECT * FROM public.sp35_execucoes ORDER BY iniciado_em DESC,id DESC LIMIT 20) r),
 'alertas_persistidos',(SELECT count(*) FROM public.sp35_alertas x JOIN private.sp35_alertas_atuais a USING(chave)),
 'alertas_encerrados',(SELECT count(*) FROM public.sp35_alertas x WHERE NOT EXISTS(SELECT 1 FROM private.sp35_alertas_atuais a WHERE a.chave=x.chave)),
 'ultimo_sucesso',(SELECT max(concluido_em) FROM public.sp35_execucoes WHERE estado='sucesso'));
END $$;
CREATE FUNCTION public.sp35_diagnostico(p_tipo text,p_pagina integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE r jsonb;
BEGIN
 IF NOT (SELECT private.dashboard_admin()) THEN RAISE EXCEPTION 'Acesso administrativo necessário' USING ERRCODE='42501'; END IF;
 IF p_tipo IS NULL OR p_tipo NOT IN ('sem_ticket','sem_tratativa','antigo','mcid_ausente','revisao_forms','email_duplicado','mcid_duplicado') OR coalesce(p_pagina,-1) NOT BETWEEN 0 AND 20000 THEN RAISE EXCEPTION 'Filtro inválido' USING ERRCODE='22023'; END IF;
 SELECT jsonb_build_object('total',(SELECT count(*) FROM private.sp35_diagnosticos WHERE tipo=p_tipo),'registros',(SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) FROM (SELECT * FROM private.sp35_diagnosticos WHERE tipo=p_tipo ORDER BY registro_id OFFSET p_pagina*50 LIMIT 50) x)) INTO r;RETURN r;
END $$;
CREATE FUNCTION public.sp35_contexto(p_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE r jsonb;
BEGIN
 IF NOT (SELECT private.dashboard_admin()) THEN RAISE EXCEPTION 'Acesso administrativo necessário' USING ERRCODE='42501'; END IF;
 SELECT jsonb_build_object('seller',s.nome,'loja',l.nome_loja,'mcid',l.mcid,'ticket',t.ticket_id,'titulo',c.titulo,'ultima_comunicacao',GREATEST(a.ultima,k.ultima)) INTO r
 FROM public.chamados c LEFT JOIN public.lojas_amazon l ON l.id=c.loja_id LEFT JOIN public.sellers s ON s.id=coalesce(c.seller_id,l.seller_id)
 LEFT JOIN LATERAL (SELECT ticket_id FROM public.tickets_zendesk WHERE chamado_id=c.id ORDER BY criado_em DESC,id DESC LIMIT 1) t ON true
 LEFT JOIN LATERAL (SELECT max(criado_em) ultima FROM public.tratativas WHERE chamado_id=c.id AND autor_tipo IN ('Amazon','Seller Pro') AND criado_em<=now()) a ON true
 LEFT JOIN LATERAL (SELECT greatest(max(ultima_resposta_amazon) FILTER(WHERE ultima_resposta_amazon<=now()),max(ultima_cobranca) FILTER(WHERE ultima_cobranca<=now())) ultima FROM public.tickets_zendesk WHERE chamado_id=c.id) k ON true WHERE c.id=p_id;
 RETURN r;
END $$;
CREATE FUNCTION public.sp35_historico_alertas(p_pagina integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE r jsonb;
BEGIN
 IF NOT (SELECT private.dashboard_admin()) THEN RAISE EXCEPTION 'Acesso administrativo necessário' USING ERRCODE='42501'; END IF;
 IF coalesce(p_pagina,-1) NOT BETWEEN 0 AND 20000 THEN RAISE EXCEPTION 'Página inválida' USING ERRCODE='22023'; END IF;
 SELECT jsonb_build_object('total',(SELECT count(*) FROM public.sp35_alertas),'registros',(SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) FROM (SELECT x.chave,x.tipo,x.chamado_id,x.detectado_em,x.ultimo_visto_em,x.encerrado_em,a.chave IS NOT NULL ativo,l.chave IS NOT NULL lido,c.titulo FROM public.sp35_alertas x LEFT JOIN private.sp35_alertas_atuais a USING(chave) LEFT JOIN public.sp34_leituras l ON l.chave=x.chave AND l.usuario_id=(SELECT auth.uid()) LEFT JOIN public.chamados c ON c.id=x.chamado_id ORDER BY x.detectado_em DESC,x.chave OFFSET p_pagina*50 LIMIT 50) x)) INTO r;RETURN r;
END $$;
REVOKE ALL ON FUNCTION public.sp35_painel(),public.sp35_diagnostico(text,integer),public.sp35_contexto(uuid),public.sp35_historico_alertas(integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sp35_painel(),public.sp35_diagnostico(text,integer),public.sp35_contexto(uuid),public.sp35_historico_alertas(integer) TO authenticated;
SELECT cron.schedule('sellerpro-sp35-automacoes','*/30 * * * *','SELECT private.sp35_executar();');
NOTIFY pgrst,'reload schema';