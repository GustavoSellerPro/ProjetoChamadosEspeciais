SET LOCAL lock_timeout='5s';
-- SP34: calendário, conferências compartilhadas e acompanhamento; sem responsáveis ou prioridades.
CREATE TABLE public.sp34_feriados (dia date PRIMARY KEY, descricao text NOT NULL CHECK(length(btrim(descricao)) BETWEEN 1 AND 120));
CREATE TABLE public.sp34_conferencias (
 chamado_id uuid NOT NULL REFERENCES public.chamados(id) ON DELETE CASCADE,
 dia date NOT NULL, conferido_em timestamptz NOT NULL DEFAULT clock_timestamp(),
 ator_id uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
 PRIMARY KEY(chamado_id,dia)
);
CREATE TABLE public.sp34_leituras (
 usuario_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.usuarios(id) ON DELETE CASCADE,
 chave text NOT NULL CHECK(length(chave) BETWEEN 1 AND 200),
 lido_em timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(usuario_id,chave)
);
ALTER TABLE public.sp34_feriados ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sp34_conferencias ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sp34_leituras ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sp34_feriados,public.sp34_conferencias,public.sp34_leituras FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,DELETE ON public.sp34_feriados TO authenticated;
GRANT SELECT ON public.sp34_conferencias TO authenticated;
GRANT SELECT ON public.sp34_leituras TO authenticated;
GRANT INSERT(chave) ON public.sp34_leituras TO authenticated;
CREATE POLICY sp34_calendario_admin ON public.sp34_feriados FOR ALL TO authenticated USING ((SELECT private.dashboard_admin())) WITH CHECK ((SELECT private.dashboard_admin()));
CREATE POLICY sp34_conferencias_admin ON public.sp34_conferencias FOR SELECT TO authenticated USING ((SELECT private.dashboard_admin()));
CREATE POLICY sp34_leituras_proprias ON public.sp34_leituras FOR SELECT TO authenticated USING ((SELECT private.dashboard_admin()) AND usuario_id=(SELECT auth.uid()));
CREATE POLICY sp34_leituras_inserir ON public.sp34_leituras FOR INSERT TO authenticated WITH CHECK ((SELECT private.dashboard_admin()) AND usuario_id=(SELECT auth.uid()));
ALTER TABLE public.chamados ADD COLUMN sp34_reaberto_em timestamptz;
CREATE FUNCTION private.sp34_ciclo() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF TG_OP='INSERT' THEN NEW.sp34_reaberto_em:=NULL;
 ELSIF OLD.status IN ('Finalizado','Desistência') AND NEW.status IN ('Aguardando Amazon','Pendente Seller') THEN NEW.sp34_reaberto_em:=clock_timestamp();
 ELSE NEW.sp34_reaberto_em:=OLD.sp34_reaberto_em; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.sp34_ciclo() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER sp34_ciclo BEFORE INSERT OR UPDATE ON public.chamados FOR EACH ROW EXECUTE FUNCTION private.sp34_ciclo();
-- Atribui a autoria real das novas tratativas autenticadas, sem reescrever o passado.
CREATE FUNCTION private.sp34_autoria() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NOT NULL AND (SELECT private.dashboard_admin()) THEN NEW.responsavel_id:=auth.uid(); END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.sp34_autoria() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER sp34_autoria BEFORE INSERT ON public.tratativas FOR EACH ROW EXECUTE FUNCTION private.sp34_autoria();
CREATE INDEX sp34_tratativas_caso_data ON public.tratativas(chamado_id,criado_em DESC,id DESC);
CREATE INDEX sp34_tratativas_enviadas ON public.tratativas(criado_em,responsavel_id) WHERE autor_tipo='Seller Pro';
CREATE INDEX sp34_tickets_caso ON public.tickets_zendesk(chamado_id,criado_em DESC);
-- Sexta-feira da Paixão via algoritmo gregoriano; feriados nacionais fixos + datas locais configuráveis.
CREATE FUNCTION private.sp34_pascoa(y integer) RETURNS date LANGUAGE plpgsql IMMUTABLE STRICT SET search_path='' AS $$
DECLARE a int:=y%19; b int:=y/100; c int:=y%100; d int:=b/4; e int:=b%4; f int:=(b+8)/25; g int:=(b-f+1)/3; h int:=(19*a+b-d-g+15)%30; i int:=c/4; k int:=c%4; l int:=(32+2*e+2*i-h-k)%7; m int:=(a+11*h+22*l)/451; n int:=h+l-7*m+114;
BEGIN RETURN make_date(y,n/31,n%31+1); END $$;
CREATE FUNCTION private.sp34_dia_util(d date) RETURNS boolean LANGUAGE sql STABLE STRICT SET search_path='' AS $$
 SELECT extract(isodow FROM d) BETWEEN 1 AND 5
 AND to_char(d,'MM-DD') NOT IN ('01-01','04-21','05-01','09-07','10-12','11-02','11-15','11-20','12-25')
 AND d<>private.sp34_pascoa(extract(year FROM d)::integer)-2
 AND NOT EXISTS(SELECT 1 FROM public.sp34_feriados f WHERE f.dia=d)
$$;
REVOKE ALL ON FUNCTION private.sp34_pascoa(integer),private.sp34_dia_util(date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.sp34_pascoa(integer),private.sp34_dia_util(date) TO authenticated;
CREATE VIEW private.sp34_casos WITH (security_invoker=true) AS
WITH base AS (
 SELECT c.id,c.titulo,c.status,c.criado_em,coalesce(c.sp34_reaberto_em,c.criado_em) ciclo,
 (now() AT TIME ZONE 'America/Sao_Paulo')::date hoje,
 t.criado_em ultima_tratativa,t.autor_tipo ultima_origem,u.nome ultimo_analista,
 GREATEST(t.criado_em,k.ultima_resposta,k.ultima_cobranca) ultima_comunicacao,
 k.ultimo_ticket,
 r.dia ultima_conferencia,r.conferido_em,ru.nome conferido_por
 FROM public.chamados c
 LEFT JOIN LATERAL (SELECT a.criado_em,a.autor_tipo,a.responsavel_id FROM public.tratativas a WHERE a.chamado_id=c.id AND a.autor_tipo IN ('Amazon','Seller Pro') AND a.criado_em<=now() ORDER BY a.criado_em DESC,a.id DESC LIMIT 1) t ON true
 LEFT JOIN public.usuarios u ON u.id=t.responsavel_id
 LEFT JOIN LATERAL (SELECT max(criado_em) FILTER(WHERE criado_em<=now()) ultimo_ticket,max(ultima_resposta_amazon) FILTER(WHERE ultima_resposta_amazon<=now()) ultima_resposta,max(ultima_cobranca) FILTER(WHERE ultima_cobranca<=now()) ultima_cobranca FROM public.tickets_zendesk k WHERE k.chamado_id=c.id) k ON true
 LEFT JOIN LATERAL (SELECT a.dia,a.conferido_em,a.ator_id FROM public.sp34_conferencias a WHERE a.chamado_id=c.id ORDER BY a.dia DESC LIMIT 1) r ON true
 LEFT JOIN public.usuarios ru ON ru.id=r.ator_id
 WHERE c.status IN ('Aguardando Amazon','Pendente Seller')
), calc AS (
 SELECT b.*,private.sp34_dia_util(hoje) dia_util,
 GREATEST(0,hoje-(criado_em AT TIME ZONE 'America/Sao_Paulo')::date) dias_aberto,
 CASE WHEN status='Aguardando Amazon' THEN (GREATEST(ciclo,coalesce(ultima_comunicacao,ultimo_ticket,criado_em)) AT TIME ZONE 'America/Sao_Paulo')::date+5 END proxima_cobranca,
 CASE WHEN ultima_comunicacao IS NULL THEN 'Sem comunicação registrada; referência inicial' WHEN ultima_comunicacao<ciclo THEN 'Referência: reabertura' ELSE 'Última comunicação registrada' END base_cobranca
 FROM base b
)
SELECT calc.*,coalesce(ultima_conferencia=hoje,false) conferido_hoje,
 (dia_util AND NOT coalesce(ultima_conferencia=hoje,false)) conferencia_pendente,
 coalesce(proxima_cobranca<=hoje,false) cobranca_pendente,(dias_aberto>=30) antigo
FROM calc;
REVOKE ALL ON private.sp34_casos FROM PUBLIC,anon,authenticated;
GRANT SELECT ON private.sp34_casos TO authenticated;
CREATE FUNCTION private.sp34_confirmar(p_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE d date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date; n int;
BEGIN
 IF NOT (SELECT private.dashboard_admin()) THEN RAISE EXCEPTION 'Acesso administrativo necessário' USING ERRCODE='42501'; END IF;
 IF NOT private.sp34_dia_util(d) THEN RAISE EXCEPTION 'Hoje não é dia útil de conferência' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM public.chamados WHERE id=p_id AND status IN ('Aguardando Amazon','Pendente Seller') FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Chamado inexistente ou encerrado' USING ERRCODE='22023'; END IF;
 INSERT INTO public.sp34_conferencias(chamado_id,dia,ator_id) VALUES(p_id,d,auth.uid()) ON CONFLICT(chamado_id,dia) DO NOTHING;
 GET DIAGNOSTICS n=ROW_COUNT;
 RETURN jsonb_build_object('registrado',n=1,'dia',d);
END $$;
CREATE FUNCTION public.sp34_confirmar(p_id uuid) RETURNS jsonb LANGUAGE sql SET search_path='' AS $$ SELECT private.sp34_confirmar(p_id) $$;
CREATE FUNCTION public.sp34_caso(p_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE r jsonb;
BEGIN IF NOT (SELECT private.dashboard_admin()) THEN RAISE EXCEPTION 'Acesso administrativo necessário' USING ERRCODE='42501'; END IF;
 SELECT to_jsonb(c) INTO r FROM private.sp34_casos c WHERE id=p_id;
 RETURN r;
END $$;
CREATE FUNCTION public.sp34_painel(p_filtro text DEFAULT 'todos',p_pagina integer DEFAULT 0,p_busca text DEFAULT '',p_inicio date DEFAULT NULL,p_fim date DEFAULT NULL,p_alerta_pagina integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE d date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date; ini date:=coalesce(p_inicio,d); fim date:=coalesce(p_fim,d); r jsonb;
BEGIN
 IF NOT (SELECT private.dashboard_admin()) THEN RAISE EXCEPTION 'Acesso administrativo necessário' USING ERRCODE='42501'; END IF;
 IF p_filtro IS NULL OR p_filtro NOT IN ('todos','conferidos','conferencia','cobranca','antigos','amazon','seller') OR coalesce(p_pagina,-1) NOT BETWEEN 0 AND 20000 OR coalesce(p_alerta_pagina,-1) NOT BETWEEN 0 AND 20000 OR ini>fim OR fim-ini>366 OR fim>d OR length(coalesce(p_busca,''))>150 THEN RAISE EXCEPTION 'Filtros inválidos' USING ERRCODE='22023'; END IF;
 WITH c AS MATERIALIZED (SELECT * FROM private.sp34_casos),
 filtrados AS MATERIALIZED (SELECT * FROM c WHERE (coalesce(p_busca,'')='' OR titulo ILIKE '%'||p_busca||'%' OR replace(id::text,'-','') ILIKE '%'||replace(p_busca,'-','')||'%') AND CASE p_filtro WHEN 'conferidos' THEN conferido_hoje WHEN 'conferencia' THEN conferencia_pendente WHEN 'cobranca' THEN cobranca_pendente WHEN 'antigos' THEN antigo WHEN 'amazon' THEN status='Aguardando Amazon' WHEN 'seller' THEN status='Pendente Seller' ELSE true END),
 alertas AS MATERIALIZED (
 SELECT 'idade:'||id||':'||extract(epoch FROM ciclo)::text chave,'idade' tipo,id chamado_id,titulo,dias_aberto::text detalhe FROM c WHERE antigo
 UNION ALL SELECT 'cobranca:'||id||':'||proxima_cobranca::text,'cobranca',id,titulo,proxima_cobranca::text FROM c WHERE cobranca_pendente
 UNION ALL SELECT 'conferencia:'||d::text,'conferencia',NULL::uuid,'Conferências de hoje pendentes',count(*)::text FROM c WHERE conferencia_pendente HAVING count(*)>0
 ), alertas_lidos AS MATERIALIZED (SELECT a.*,l.chave IS NOT NULL lido FROM alertas a LEFT JOIN public.sp34_leituras l ON l.usuario_id=(SELECT auth.uid()) AND l.chave=a.chave),
 prod AS MATERIALIZED (
 SELECT t.responsavel_id,coalesce(u.nome,'Sem autoria registrada') nome,count(*) total
 FROM public.tratativas t LEFT JOIN public.usuarios u ON u.id=t.responsavel_id
 WHERE t.autor_tipo='Seller Pro' AND t.criado_em>=ini::timestamp AT TIME ZONE 'America/Sao_Paulo' AND t.criado_em<(fim+1)::timestamp AT TIME ZONE 'America/Sao_Paulo' GROUP BY t.responsavel_id,u.nome
 )
 SELECT jsonb_build_object('hoje',d,'dia_util',private.sp34_dia_util(d),
 'ativos',(SELECT count(*) FROM c),'conferidos',(SELECT count(*) FROM c WHERE conferido_hoje),'pendentes',(SELECT count(*) FROM c WHERE conferencia_pendente),'cobrancas',(SELECT count(*) FROM c WHERE cobranca_pendente),'antigos',(SELECT count(*) FROM c WHERE antigo),
 'enviadas_hoje',(SELECT count(*) FROM public.tratativas WHERE autor_tipo='Seller Pro' AND criado_em>=d::timestamp AT TIME ZONE 'America/Sao_Paulo' AND criado_em<(d+1)::timestamp AT TIME ZONE 'America/Sao_Paulo'),
 'total',(SELECT count(*) FROM filtrados),'casos',(SELECT coalesce(jsonb_agg(to_jsonb(z)),'[]'::jsonb) FROM (SELECT * FROM filtrados ORDER BY cobranca_pendente DESC,conferencia_pendente DESC,criado_em,id OFFSET p_pagina*50 LIMIT 50) z),
 'produtividade',(SELECT coalesce(jsonb_agg(to_jsonb(z) ORDER BY total DESC,nome),'[]'::jsonb) FROM prod z),
 'alertas_total',(SELECT count(*) FROM alertas_lidos),'nao_lidos',(SELECT count(*) FROM alertas_lidos WHERE NOT lido),
 'alertas',(SELECT coalesce(jsonb_agg(to_jsonb(z)),'[]'::jsonb) FROM (SELECT * FROM alertas_lidos ORDER BY lido,tipo,chave OFFSET p_alerta_pagina*50 LIMIT 50) z)
 ) INTO r; RETURN r;
END $$;
REVOKE ALL ON FUNCTION private.sp34_confirmar(uuid),public.sp34_confirmar(uuid),public.sp34_caso(uuid),public.sp34_painel(text,integer,text,date,date,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.sp34_confirmar(uuid),public.sp34_confirmar(uuid),public.sp34_caso(uuid),public.sp34_painel(text,integer,text,date,date,integer) TO authenticated;
NOTIFY pgrst,'reload schema';