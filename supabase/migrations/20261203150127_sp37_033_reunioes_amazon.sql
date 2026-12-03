SET LOCAL lock_timeout='5s';
CREATE TABLE public.sp37_reunioes(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), dia date NOT NULL, titulo text NOT NULL CHECK(length(btrim(titulo)) BETWEEN 1 AND 150),
 pauta jsonb NOT NULL CHECK(jsonb_typeof(pauta)='array' AND jsonb_array_length(pauta) BETWEEN 1 AND 500),
 notas jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(notas)='object'),
 estado text NOT NULL DEFAULT 'aberta' CHECK(estado IN ('aberta','concluida')),
 revisao integer NOT NULL DEFAULT 1 CHECK(revisao>0),
 criado_em timestamptz NOT NULL DEFAULT now(), atualizado_em timestamptz NOT NULL DEFAULT now(),
 criado_por uuid REFERENCES public.usuarios(id) ON DELETE SET NULL, atualizado_por uuid REFERENCES public.usuarios(id) ON DELETE SET NULL
);
CREATE INDEX sp37_reunioes_data ON public.sp37_reunioes(dia DESC,criado_em DESC,id);
ALTER TABLE public.sp37_reunioes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sp37_reunioes FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.sp37_reunioes TO authenticated;
CREATE POLICY sp37_reunioes_admin ON public.sp37_reunioes FOR SELECT TO authenticated USING ((SELECT private.dashboard_admin()));
CREATE FUNCTION private.sp37_pauta() RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT coalesce(jsonb_agg(to_jsonb(z) ORDER BY z.criado_em,z.id),'[]'::jsonb) FROM (
 SELECT c.id,c.titulo,coalesce(nullif(c.resumo,''),nullif(c.descricao_original,''),c.titulo) resumo,
 c.status,c.criado_em,c.finalizado_em,coalesce(c.categoria_caminho,'Não definida') categoria,
 c.raiz_nome categoria_principal,
 coalesce(l.mcid,'') mcid,
 CASE WHEN c.status IN ('Finalizado','Desistência') THEN NULL ELSE greatest(0,(now() AT TIME ZONE 'America/Sao_Paulo')::date-(c.criado_em AT TIME ZONE 'America/Sao_Paulo')::date) END dias_aberto,
 greatest(t.ultima,k.resposta,k.cobranca) ultima_comunicacao,
 coalesce(k.tickets,'[]'::jsonb) tickets
 FROM private.sp36_classificados c
 LEFT JOIN public.lojas_amazon l ON l.id=c.loja_id
 LEFT JOIN LATERAL (SELECT max(a.criado_em) ultima FROM public.tratativas a WHERE a.chamado_id=c.id AND a.autor_tipo IN ('Amazon','Seller Pro') AND a.criado_em<=now()) t ON true
 LEFT JOIN LATERAL (SELECT max(x.ultima_resposta_amazon) FILTER(WHERE x.ultima_resposta_amazon<=now()) resposta,max(x.ultima_cobranca) FILTER(WHERE x.ultima_cobranca<=now()) cobranca,
 jsonb_agg(jsonb_build_object('ticket_id',x.ticket_id,'url_ticket',x.url_ticket) ORDER BY x.criado_em DESC,x.id DESC) tickets
 FROM public.tickets_zendesk x WHERE x.chamado_id=c.id) k ON true
 WHERE c.importante_reuniao
 ORDER BY c.criado_em,c.id LIMIT 501) z
$$;
REVOKE ALL ON FUNCTION private.sp37_pauta() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.sp37_pauta() TO authenticated;
CREATE FUNCTION public.sp37_pauta() RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $$
BEGIN IF NOT (SELECT private.dashboard_admin()) THEN RAISE EXCEPTION 'Acesso administrativo necessário' USING ERRCODE='42501';END IF;RETURN private.sp37_pauta();END $$;
CREATE FUNCTION private.sp37_criar(p_dia date,p_titulo text,p_ids uuid[]) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p jsonb;rid uuid;
BEGIN
 IF auth.uid() IS NULL OR NOT (SELECT private.dashboard_admin()) THEN RAISE EXCEPTION 'Acesso administrativo necessário' USING ERRCODE='42501';END IF;
 IF p_dia IS NULL OR p_dia NOT BETWEEN date '2000-01-01' AND ((now() AT TIME ZONE 'America/Sao_Paulo')::date+366) OR coalesce(length(btrim(p_titulo)),0) NOT BETWEEN 1 AND 150 OR coalesce(cardinality(p_ids),0) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'Pauta, data ou título inválido' USING ERRCODE='22023';END IF;
 p:=private.sp37_pauta();
 IF jsonb_array_length(p)<>cardinality(p_ids) OR EXISTS(SELECT 1 FROM jsonb_array_elements(p) x WHERE NOT ((x->>'id')::uuid=ANY(p_ids))) OR (SELECT count(DISTINCT x) FROM unnest(p_ids) x)<>cardinality(p_ids) THEN RAISE EXCEPTION 'A seleção mudou. Atualize a pauta antes de registrar.' USING ERRCODE='40001';END IF;
 INSERT INTO public.sp37_reunioes(dia,titulo,pauta,criado_por,atualizado_por) VALUES(p_dia,btrim(p_titulo),p,auth.uid(),auth.uid()) RETURNING id INTO rid;
 INSERT INTO public.registro_atividades(ator_id,origem,tabela,registro_id,acao,campos,anterior,atual) VALUES(auth.uid(),'usuario','sp37_reunioes',rid::text,'INSERT',ARRAY['dia','titulo','pauta'],'{}',jsonb_build_object('total',jsonb_array_length(p),'estado','aberta'));
 RETURN rid;
END $$;
CREATE FUNCTION public.sp37_criar(p_dia date,p_titulo text,p_ids uuid[]) RETURNS uuid LANGUAGE sql SET search_path='' AS $$SELECT private.sp37_criar(p_dia,p_titulo,p_ids)$$;
CREATE FUNCTION private.sp37_salvar(p_id uuid,p_revisao integer,p_notas jsonb,p_estado text) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE m public.sp37_reunioes%ROWTYPE;rev integer;
BEGIN
 IF auth.uid() IS NULL OR NOT (SELECT private.dashboard_admin()) THEN RAISE EXCEPTION 'Acesso administrativo necessário' USING ERRCODE='42501';END IF;
 IF p_estado IS NULL OR p_estado NOT IN ('aberta','concluida') OR p_notas IS NULL OR jsonb_typeof(p_notas)<>'object' OR octet_length(p_notas::text)>3000000 THEN RAISE EXCEPTION 'Registro inválido' USING ERRCODE='22023';END IF;
 SELECT * INTO m FROM public.sp37_reunioes WHERE id=p_id FOR UPDATE;
 IF NOT FOUND OR m.revisao IS DISTINCT FROM p_revisao THEN RAISE EXCEPTION 'Registro alterado por outra pessoa. Reabra a reunião antes de salvar.' USING ERRCODE='40001';END IF;
 IF EXISTS(SELECT 1 FROM jsonb_each(p_notas) n WHERE NOT EXISTS(SELECT 1 FROM jsonb_array_elements(m.pauta) x WHERE x->>'id'=n.key) OR jsonb_typeof(n.value)<>'object') THEN RAISE EXCEPTION 'Item inválido' USING ERRCODE='22023';END IF;
 IF EXISTS(SELECT 1 FROM jsonb_each(p_notas) n CROSS JOIN LATERAL jsonb_each(n.value) f WHERE f.key NOT IN ('assunto','posicionamento','pendencia','situacao') OR jsonb_typeof(f.value)<>'string' OR length(f.value#>>'{}')>4000 OR (f.key='situacao' AND f.value#>>'{}' NOT IN ('pendente','concluida','sem_pendencia'))) THEN RAISE EXCEPTION 'Anotação inválida' USING ERRCODE='22023';END IF;
 UPDATE public.sp37_reunioes SET notas=p_notas,estado=p_estado,revisao=revisao+1,atualizado_em=clock_timestamp(),atualizado_por=auth.uid() WHERE id=p_id RETURNING revisao INTO rev;
 INSERT INTO public.registro_atividades(ator_id,origem,tabela,registro_id,acao,campos,anterior,atual) VALUES(auth.uid(),'usuario','sp37_reunioes',p_id::text,'UPDATE',ARRAY['notas','estado'],jsonb_build_object('estado',m.estado,'revisao',m.revisao),jsonb_build_object('estado',p_estado,'revisao',rev));
 RETURN rev;
END $$;
CREATE FUNCTION public.sp37_salvar(p_id uuid,p_revisao integer,p_notas jsonb,p_estado text) RETURNS integer LANGUAGE sql SET search_path='' AS $$SELECT private.sp37_salvar(p_id,p_revisao,p_notas,p_estado)$$;
CREATE FUNCTION public.sp37_historico(p_pagina integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $$
BEGIN IF NOT (SELECT private.dashboard_admin()) THEN RAISE EXCEPTION 'Acesso administrativo necessário' USING ERRCODE='42501';END IF;
 IF coalesce(p_pagina,-1) NOT BETWEEN 0 AND 20000 THEN RAISE EXCEPTION 'Página inválida' USING ERRCODE='22023';END IF;
 RETURN jsonb_build_object('total',(SELECT count(*) FROM public.sp37_reunioes),'registros',(SELECT coalesce(jsonb_agg(to_jsonb(z) ORDER BY dia DESC,criado_em DESC,id),'[]') FROM (SELECT id,dia,titulo,estado,criado_em,atualizado_em,jsonb_array_length(pauta) total,coalesce((SELECT count(*) FROM jsonb_each(notas) n WHERE n.value->>'situacao'='pendente'),0) pendencias FROM public.sp37_reunioes ORDER BY dia DESC,criado_em DESC,id OFFSET p_pagina*25 LIMIT 25) z));
END $$;
CREATE FUNCTION public.sp37_detalhe(p_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE r jsonb;BEGIN IF NOT (SELECT private.dashboard_admin()) THEN RAISE EXCEPTION 'Acesso administrativo necessário' USING ERRCODE='42501';END IF;
 SELECT to_jsonb(m)||jsonb_build_object('autor',a.nome,'editor',b.nome) INTO r FROM public.sp37_reunioes m LEFT JOIN public.usuarios a ON a.id=m.criado_por LEFT JOIN public.usuarios b ON b.id=m.atualizado_por WHERE m.id=p_id;
 IF r IS NULL THEN RAISE EXCEPTION 'Reunião não encontrada' USING ERRCODE='22023';END IF;RETURN r;END $$;
REVOKE ALL ON FUNCTION private.sp37_criar(date,text,uuid[]),private.sp37_salvar(uuid,integer,jsonb,text),public.sp37_pauta(),public.sp37_criar(date,text,uuid[]),public.sp37_salvar(uuid,integer,jsonb,text),public.sp37_historico(integer),public.sp37_detalhe(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.sp37_criar(date,text,uuid[]),private.sp37_salvar(uuid,integer,jsonb,text),public.sp37_pauta(),public.sp37_criar(date,text,uuid[]),public.sp37_salvar(uuid,integer,jsonb,text),public.sp37_historico(integer),public.sp37_detalhe(uuid) TO authenticated;
NOTIFY pgrst,'reload schema';