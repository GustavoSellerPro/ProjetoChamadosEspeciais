SET LOCAL lock_timeout='5s';
CREATE FUNCTION public.sp33_saude() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE r jsonb;
BEGIN
 IF NOT (SELECT private.dashboard_admin()) THEN RAISE EXCEPTION 'Acesso administrativo necessário' USING ERRCODE='42501'; END IF;
 SELECT jsonb_build_object(
 'verificado_em',now(),
 'recebidos_24h',(SELECT count(*) FROM public.entradas_forms WHERE origem_tipo='novo' AND recebido_em>=now()-interval '24 hours'),
 'ultimo_recebimento',(SELECT max(recebido_em) FROM public.entradas_forms WHERE origem_tipo='novo'),
 'cadastros_automaticos_24h',(SELECT count(*) FROM public.entradas_forms WHERE origem_tipo='novo' AND cadastro_status='automatico' AND cadastro_atualizado_em>=now()-interval '24 hours'),
 'revisao',(SELECT count(*) FROM public.entradas_forms WHERE origem_tipo='novo' AND status='pendente' AND cadastro_status='revisao'),
 'reprocessaveis',(SELECT count(*) FROM public.entradas_forms WHERE origem_tipo='novo' AND status='pendente' AND seller_id IS NULL AND loja_id IS NULL AND chamado_id IS NULL AND (cadastro_status='aguardando' OR (cadastro_status='revisao' AND cadastro_motivo='Falha interna de cadastro automático; consulte os logs do banco'))),
 'erros_24h',(SELECT count(*) FROM public.eventos_sistema WHERE nivel='erro' AND ocorrido_em>=now()-interval '24 hours'),
 'duracao_media_ms',(SELECT round(avg(duracao_ms)) FROM public.eventos_sistema WHERE origem='receber-formulario' AND nivel IN ('sucesso','informacao') AND ocorrido_em>=now()-interval '24 hours'),
 'taxa_sucesso_forms',(SELECT round(100.0*count(*) FILTER(WHERE nivel IN ('sucesso','informacao'))/nullif(count(*),0),1) FROM public.eventos_sistema WHERE origem='receber-formulario' AND ocorrido_em>=now()-interval '24 hours'),
 'integracoes',(SELECT jsonb_agg(jsonb_build_object('origem',s.origem,'ultimo_evento',e.ocorrido_em,'nivel',e.nivel,'codigo',e.codigo,'ultimo_sucesso',(SELECT max(z.ocorrido_em) FROM public.eventos_sistema z WHERE z.origem=s.origem AND z.nivel IN ('sucesso','informacao'))) ORDER BY s.ord) FROM (VALUES ('receber-formulario',1),('cadastro_automatico',2),('gerenciar-funcionarios',3),('criar-funcionario',4),('definir-senha',5),('apps_script',6)) s(origem,ord) LEFT JOIN LATERAL (SELECT ocorrido_em,nivel,codigo FROM public.eventos_sistema x WHERE x.origem=s.origem ORDER BY ocorrido_em DESC,id DESC LIMIT 1) e ON true),
 'alertas',(SELECT coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) FROM (SELECT origem,codigo,count(*) total,max(ocorrido_em) ultimo FROM public.eventos_sistema WHERE nivel IN ('alerta','erro') AND ocorrido_em>=now()-interval '24 hours' GROUP BY origem,codigo ORDER BY max(ocorrido_em) DESC LIMIT 20) q),
 'dias',(SELECT jsonb_agg(jsonb_build_object('dia',d::date,'total',(SELECT count(*) FROM public.entradas_forms f WHERE f.origem_tipo='novo' AND f.recebido_em>=d AT TIME ZONE 'America/Sao_Paulo' AND f.recebido_em<(d+interval '1 day') AT TIME ZONE 'America/Sao_Paulo')) ORDER BY d) FROM generate_series(date_trunc('day',now() AT TIME ZONE 'America/Sao_Paulo')-interval '6 days',date_trunc('day',now() AT TIME ZONE 'America/Sao_Paulo'),interval '1 day') d)
 ) INTO r; RETURN r;
END $$;
REVOKE ALL ON FUNCTION public.sp33_saude() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sp33_saude() TO authenticated;
CREATE FUNCTION private.sp33_reprocessar(p_entrada_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE f public.entradas_forms%ROWTYPE; r jsonb; resultado text;
BEGIN
 IF NOT (SELECT private.dashboard_admin()) THEN RAISE EXCEPTION 'Acesso administrativo necessário' USING ERRCODE='42501'; END IF;
 IF NOT pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended('sellerpro-forms-auto-cadastro',0)) THEN RAISE EXCEPTION 'Cadastro em execução. Tente novamente.' USING ERRCODE='55P03'; END IF;
 SELECT * INTO f FROM public.entradas_forms WHERE id=p_entrada_id FOR UPDATE NOWAIT;
 IF NOT FOUND THEN RAISE EXCEPTION 'Formulário inexistente' USING ERRCODE='P0002'; END IF;
 IF f.origem_tipo<>'novo' OR f.status<>'pendente' OR f.seller_id IS NOT NULL OR f.loja_id IS NOT NULL OR f.chamado_id IS NOT NULL OR NOT (f.cadastro_status='aguardando' OR (f.cadastro_status='revisao' AND f.cadastro_motivo='Falha interna de cadastro automático; consulte os logs do banco')) THEN
 RAISE EXCEPTION 'Registro não elegível. Revise manualmente; vínculos e conflitos não são reprocessados.' USING ERRCODE='22023';
 END IF;
 r:=private.forms_auto_vincular(p_entrada_id);
 resultado:=r->>'resultado';
 BEGIN INSERT INTO public.eventos_sistema(origem,operacao,nivel,codigo,ator_id) VALUES('cadastro_automatico','reprocessamento',CASE WHEN resultado='automatico' THEN 'sucesso' WHEN resultado='erro_contido' THEN 'erro' ELSE 'alerta' END,'CAD_RETRY',auth.uid()); EXCEPTION WHEN OTHERS THEN RAISE LOG 'SP33: falha ao registrar tentativa (SQLSTATE %)',SQLSTATE; END;
 RETURN jsonb_build_object('resultado',resultado);
END $$;
REVOKE ALL ON FUNCTION private.sp33_reprocessar(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.sp33_reprocessar(uuid) TO authenticated;
CREATE FUNCTION public.sp33_reprocessar(p_entrada_id uuid) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT private.sp33_reprocessar(p_entrada_id) $$;
REVOKE ALL ON FUNCTION public.sp33_reprocessar(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sp33_reprocessar(uuid) TO authenticated;
NOTIFY pgrst,'reload schema';