SET LOCAL lock_timeout='5s';
CREATE OR REPLACE FUNCTION public.sp34_painel(p_filtro text DEFAULT 'todos'::text, p_pagina integer DEFAULT 0, p_busca text DEFAULT ''::text, p_inicio date DEFAULT NULL::date, p_fim date DEFAULT NULL::date, p_alerta_pagina integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE d date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date; ini date:=coalesce(p_inicio,d); fim date:=coalesce(p_fim,d); r jsonb;
BEGIN
 IF NOT (SELECT private.dashboard_admin()) THEN RAISE EXCEPTION 'Acesso administrativo necessário' USING ERRCODE='42501'; END IF;
 IF p_filtro IS NULL OR p_filtro NOT IN ('todos','conferidos','conferencia','cobranca','antigos','amazon','seller') OR coalesce(p_pagina,-1) NOT BETWEEN 0 AND 20000 OR coalesce(p_alerta_pagina,-1) NOT BETWEEN 0 AND 20000 OR ini>fim OR fim-ini>366 OR fim>d OR length(coalesce(p_busca,''))>150 THEN RAISE EXCEPTION 'Filtros inválidos' USING ERRCODE='22023'; END IF;
 WITH c AS MATERIALIZED (SELECT * FROM private.sp34_casos),
 filtrados AS MATERIALIZED (SELECT * FROM c WHERE (coalesce(p_busca,'')='' OR titulo ILIKE '%'||p_busca||'%' OR replace(id::text,'-','') ILIKE '%'||replace(p_busca,'-','')||'%' OR EXISTS (SELECT 1 FROM public.tickets_zendesk tz WHERE tz.chamado_id=c.id AND strpos(lower(tz.ticket_id),lower(ltrim(btrim(p_busca),'#'))) > 0 AND nullif(ltrim(btrim(p_busca),'#'),'') IS NOT NULL)) AND CASE p_filtro WHEN 'conferidos' THEN conferido_hoje WHEN 'conferencia' THEN conferencia_pendente WHEN 'cobranca' THEN cobranca_pendente WHEN 'antigos' THEN antigo WHEN 'amazon' THEN status='Aguardando Amazon' WHEN 'seller' THEN status='Pendente Seller' ELSE true END),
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
 'total',(SELECT count(*) FROM filtrados),'casos',(SELECT coalesce(jsonb_agg(to_jsonb(z)||jsonb_build_object('tickets',coalesce((SELECT jsonb_agg(t.ticket_id ORDER BY t.criado_em DESC,t.id DESC) FROM public.tickets_zendesk t WHERE t.chamado_id=z.id AND nullif(btrim(t.ticket_id),'') IS NOT NULL),'[]'::jsonb))),'[]'::jsonb) FROM (SELECT * FROM filtrados ORDER BY cobranca_pendente DESC,conferencia_pendente DESC,criado_em,id OFFSET p_pagina*50 LIMIT 50) z),
 'produtividade',(SELECT coalesce(jsonb_agg(to_jsonb(z) ORDER BY total DESC,nome),'[]'::jsonb) FROM prod z),
 'alertas_total',(SELECT count(*) FROM alertas_lidos),'nao_lidos',(SELECT count(*) FROM alertas_lidos WHERE NOT lido),
 'alertas',(SELECT coalesce(jsonb_agg(to_jsonb(z)),'[]'::jsonb) FROM (SELECT * FROM alertas_lidos ORDER BY lido,tipo,chave OFFSET p_alerta_pagina*50 LIMIT 50) z)
 ) INTO r; RETURN r;
END $function$;
NOTIFY pgrst,'reload schema';