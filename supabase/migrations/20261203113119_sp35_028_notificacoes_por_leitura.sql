SET LOCAL lock_timeout='5s';
-- Capture live alerts before displaying them so resolving a case cannot silently remove an unread notification.
CREATE FUNCTION private.sp35_capturar_notificacoes() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT (SELECT private.dashboard_admin()) THEN RAISE EXCEPTION 'Acesso administrativo necessário' USING ERRCODE='42501'; END IF;
 INSERT INTO public.sp35_alertas(chave,tipo,chamado_id)
 SELECT a.chave,a.tipo,a.chamado_id FROM private.sp35_alertas_atuais a
 WHERE NOT EXISTS(SELECT 1 FROM public.sp35_alertas x WHERE x.chave=a.chave)
 ORDER BY a.chave ON CONFLICT(chave) DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION private.sp35_capturar_notificacoes() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.sp35_capturar_notificacoes() TO authenticated;
CREATE FUNCTION public.sp35_notificacoes(p_novas integer DEFAULT 0,p_lidas integer DEFAULT 0,p_somente_contagem boolean DEFAULT false) RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $$
DECLARE r jsonb;
BEGIN
 IF NOT (SELECT private.dashboard_admin()) THEN RAISE EXCEPTION 'Acesso administrativo necessário' USING ERRCODE='42501'; END IF;
 IF coalesce(p_novas,-1) NOT BETWEEN 0 AND 20000 OR coalesce(p_lidas,-1) NOT BETWEEN 0 AND 20000 THEN RAISE EXCEPTION 'Página inválida' USING ERRCODE='22023'; END IF;
 PERFORM private.sp35_capturar_notificacoes();
 WITH a AS MATERIALIZED (
 SELECT x.chave,x.tipo,x.chamado_id,x.detectado_em,cur.chave IS NOT NULL ativo,l.chave IS NOT NULL lido,l.lido_em,
 coalesce(c.titulo,CASE WHEN x.tipo='conferencia' THEN 'Conferências da equipe' ELSE 'Chamado não disponível' END) titulo,
 CASE WHEN x.tipo='cobranca' THEN split_part(x.chave,':',3) WHEN x.tipo='conferencia' THEN split_part(x.chave,':',2) ELSE NULL END data_referencia
 FROM public.sp35_alertas x
 LEFT JOIN private.sp35_alertas_atuais cur ON cur.chave=x.chave
 LEFT JOIN public.sp34_leituras l ON l.chave=x.chave AND l.usuario_id=(SELECT auth.uid())
 LEFT JOIN public.chamados c ON c.id=x.chamado_id
 )
 SELECT jsonb_build_object('total_novas',(SELECT count(*) FROM a WHERE NOT lido),'total_lidas',(SELECT count(*) FROM a WHERE lido),
 'novas',CASE WHEN p_somente_contagem THEN '[]'::jsonb ELSE (SELECT coalesce(jsonb_agg(to_jsonb(z) ORDER BY detectado_em DESC,chave),'[]'::jsonb) FROM (SELECT * FROM a WHERE NOT lido ORDER BY detectado_em DESC,chave OFFSET p_novas*50 LIMIT 50) z) END,
 'lidas',CASE WHEN p_somente_contagem THEN '[]'::jsonb ELSE (SELECT coalesce(jsonb_agg(to_jsonb(z) ORDER BY lido_em DESC,chave),'[]'::jsonb) FROM (SELECT * FROM a WHERE lido ORDER BY lido_em DESC,chave OFFSET p_lidas*50 LIMIT 50) z) END) INTO r;
 RETURN r;
END $$;
REVOKE ALL ON FUNCTION public.sp35_notificacoes(integer,integer,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sp35_notificacoes(integer,integer,boolean) TO authenticated;
NOTIFY pgrst,'reload schema';