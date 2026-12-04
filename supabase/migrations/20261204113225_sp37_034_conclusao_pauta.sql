SET LOCAL lock_timeout='5s';
CREATE FUNCTION private.sp37_itens_em_pauta(p_pauta jsonb,p_notas jsonb) RETURNS uuid[] LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT coalesce(array_agg(c.id ORDER BY c.id),ARRAY[]::uuid[]) FROM jsonb_array_elements(p_pauta) x JOIN public.chamados c ON c.id=(x->>'id')::uuid WHERE c.importante_reuniao AND coalesce(p_notas->(x->>'id')->>'situacao','sem_pendencia')<>'concluida'
$$;
REVOKE ALL ON FUNCTION private.sp37_itens_em_pauta(jsonb,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.sp37_itens_em_pauta(jsonb,jsonb) TO authenticated;
CREATE FUNCTION public.sp37_acompanhamento(p_pagina integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE r jsonb;BEGIN
 IF NOT (SELECT private.dashboard_admin()) THEN RAISE EXCEPTION 'Acesso administrativo necessário' USING ERRCODE='42501';END IF;
 IF coalesce(p_pagina,-1) NOT BETWEEN 0 AND 20000 THEN RAISE EXCEPTION 'Página inválida' USING ERRCODE='22023';END IF;
 WITH b AS MATERIALIZED (SELECT m.id,m.dia,m.titulo,m.criado_em,private.sp37_itens_em_pauta(m.pauta,m.notas) ids,m.notas FROM public.sp37_reunioes m WHERE m.estado='aberta'), f AS MATERIALIZED (SELECT b.id,b.dia,b.titulo,b.criado_em,cardinality(ids) total,(SELECT count(*) FROM unnest(ids) i WHERE b.notas->i::text->>'situacao'='pendente') pendencias FROM b WHERE cardinality(ids)>0)
 SELECT jsonb_build_object('total',(SELECT count(*) FROM f),'registros',(SELECT coalesce(jsonb_agg(to_jsonb(z) ORDER BY dia DESC,criado_em DESC,id),'[]') FROM (SELECT * FROM f ORDER BY dia DESC,criado_em DESC,id OFFSET p_pagina*25 LIMIT 25) z)) INTO r;RETURN r;
END $$;
CREATE FUNCTION public.sp37_registro_ativo(p_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE r jsonb;BEGIN
 IF NOT (SELECT private.dashboard_admin()) THEN RAISE EXCEPTION 'Acesso administrativo necessário' USING ERRCODE='42501';END IF;
 SELECT public.sp37_detalhe(m.id)||jsonb_build_object('itens_ativos',CASE WHEN m.estado='aberta' THEN to_jsonb(private.sp37_itens_em_pauta(m.pauta,m.notas)) ELSE '[]'::jsonb END) INTO r FROM public.sp37_reunioes m WHERE m.id=p_id;
 IF r IS NULL THEN RAISE EXCEPTION 'Registro não encontrado' USING ERRCODE='22023';END IF;RETURN r;
END $$;
CREATE FUNCTION private.sp37_salvar_acompanhamento(p_id uuid,p_revisao integer,p_notas jsonb,p_concluidos uuid[] DEFAULT ARRAY[]::uuid[]) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE m public.sp37_reunioes%ROWTYPE; ativos uuid[]; novos uuid[]; notas jsonb; estado text; rev integer; ids uuid[];BEGIN
 IF auth.uid() IS NULL OR NOT (SELECT private.dashboard_admin()) THEN RAISE EXCEPTION 'Acesso administrativo necessário' USING ERRCODE='42501';END IF;
 IF p_notas IS NULL OR jsonb_typeof(p_notas)<>'object' OR octet_length(p_notas::text)>3000000 OR p_concluidos IS NULL OR cardinality(p_concluidos)>500 OR array_position(p_concluidos,NULL) IS NOT NULL THEN RAISE EXCEPTION 'Registro inválido' USING ERRCODE='22023';END IF;
 SELECT * INTO m FROM public.sp37_reunioes WHERE id=p_id FOR UPDATE;
 IF NOT FOUND OR m.revisao IS DISTINCT FROM p_revisao OR m.estado<>'aberta' THEN RAISE EXCEPTION 'Registro alterado. Reabra o acompanhamento.' USING ERRCODE='40001';END IF;
 PERFORM c.id FROM public.chamados c WHERE c.id IN (SELECT (x->>'id')::uuid FROM jsonb_array_elements(m.pauta) x) ORDER BY c.id FOR UPDATE;
 ativos:=private.sp37_itens_em_pauta(m.pauta,m.notas);
 IF EXISTS(SELECT 1 FROM jsonb_each(p_notas) n WHERE NOT EXISTS(SELECT 1 FROM unnest(ativos) a WHERE a::text=n.key) OR jsonb_typeof(n.value)<>'object') THEN RAISE EXCEPTION 'Um ticket saiu da pauta. Reabra o acompanhamento.' USING ERRCODE='40001';END IF;
 SELECT coalesce(array_agg(n.key::uuid ORDER BY n.key::uuid),ARRAY[]::uuid[]) INTO novos FROM jsonb_each(p_notas) n WHERE n.value->>'situacao'='concluida';
 SELECT coalesce(array_agg(x ORDER BY x),ARRAY[]::uuid[]) INTO ids FROM unnest(p_concluidos) x;
 IF novos IS DISTINCT FROM ids THEN RAISE EXCEPTION 'Confirme explicitamente os tickets concluídos.' USING ERRCODE='22023';END IF;
 notas:=m.notas||p_notas;
 UPDATE public.chamados SET importante_reuniao=false WHERE id=ANY(novos) AND importante_reuniao;
 estado:=CASE WHEN cardinality(private.sp37_itens_em_pauta(m.pauta,notas))=0 THEN 'concluida' ELSE 'aberta' END;
 rev:=private.sp37_salvar(p_id,p_revisao,notas,estado);
 RETURN jsonb_build_object('revisao',rev,'estado',estado,'notas',notas,'itens_ativos',private.sp37_itens_em_pauta(m.pauta,notas),'retirados',novos);
END $$;
CREATE FUNCTION public.sp37_salvar_acompanhamento(p_id uuid,p_revisao integer,p_notas jsonb,p_concluidos uuid[] DEFAULT ARRAY[]::uuid[]) RETURNS jsonb LANGUAGE sql SET search_path='' AS $$SELECT private.sp37_salvar_acompanhamento(p_id,p_revisao,p_notas,p_concluidos)$$;
REVOKE ALL ON FUNCTION private.sp37_salvar_acompanhamento(uuid,integer,jsonb,uuid[]),public.sp37_salvar_acompanhamento(uuid,integer,jsonb,uuid[]),public.sp37_acompanhamento(integer),public.sp37_registro_ativo(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.sp37_salvar_acompanhamento(uuid,integer,jsonb,uuid[]),public.sp37_salvar_acompanhamento(uuid,integer,jsonb,uuid[]),public.sp37_acompanhamento(integer),public.sp37_registro_ativo(uuid) TO authenticated;
NOTIFY pgrst,'reload schema';