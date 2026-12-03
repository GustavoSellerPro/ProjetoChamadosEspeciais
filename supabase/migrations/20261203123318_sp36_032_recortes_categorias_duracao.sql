SET LOCAL lock_timeout='5s';
CREATE VIEW private.sp36_arvore WITH (security_invoker=true) AS
WITH RECURSIVE a AS (
 SELECT id,parent_id,nome,id raiz,ARRAY[id] trilha,ARRAY[nome] nomes,nome::text caminho FROM public.categorias_amazon WHERE parent_id IS NULL
 UNION ALL SELECT c.id,c.parent_id,c.nome,a.raiz,a.trilha||c.id,a.nomes||c.nome,a.caminho||' / '||c.nome FROM public.categorias_amazon c JOIN a ON a.id=c.parent_id WHERE NOT c.id=ANY(a.trilha) AND cardinality(a.trilha)<20
) SELECT * FROM a;
REVOKE ALL ON private.sp36_arvore FROM PUBLIC,anon,authenticated;
GRANT SELECT ON private.sp36_arvore TO authenticated;
CREATE VIEW private.sp36_classificados WITH (security_invoker=true) AS
 SELECT c.*,coalesce(a.raiz::text,CASE WHEN nullif(btrim(c.categoria),'') IS NOT NULL THEN 'legado:'||btrim(c.categoria) ELSE 'sem' END) raiz_chave,
 coalesce(a.nomes[1],nullif(btrim(c.categoria),''),'Não definida') raiz_nome,
 coalesce(a.caminho,nullif(btrim(c.categoria),''),'Não definida') categoria_caminho,
 a.trilha,a.nomes
 FROM public.chamados c LEFT JOIN private.sp36_arvore a ON a.id=c.categoria_id;
REVOKE ALL ON private.sp36_classificados FROM PUBLIC,anon,authenticated;
GRANT SELECT ON private.sp36_classificados TO authenticated;
CREATE FUNCTION private.sp36_recorte(p_situacao text,p_categoria text,p_subcategoria text)
 RETURNS SETOF private.sp36_classificados LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT c.* FROM private.sp36_classificados c
 WHERE CASE p_situacao WHEN 'geral' THEN true WHEN 'ativos' THEN c.status IN ('Aguardando Amazon','Pendente Seller') WHEN 'encerrados' THEN c.status IN ('Finalizado','Desistência') WHEN 'resolvidos' THEN c.status='Finalizado' ELSE false END
 AND (p_categoria='' OR c.raiz_chave=p_categoria)
 AND (p_subcategoria='' OR p_subcategoria=ANY(c.trilha::text[]))
$$;
REVOKE ALL ON FUNCTION private.sp36_recorte(text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.sp36_recorte(text,text,text) TO authenticated;
CREATE FUNCTION private.sp36_grupo(c private.sp36_classificados,p_categoria text,p_subcategoria text) RETURNS text LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT CASE WHEN p_categoria='' OR c.trilha IS NULL THEN c.raiz_chave
 WHEN p_subcategoria='' THEN coalesce(c.trilha[2]::text,c.raiz_chave)
 ELSE coalesce(c.trilha[array_position(c.trilha::text[],p_subcategoria)+1]::text,p_subcategoria) END
$$;
REVOKE ALL ON FUNCTION private.sp36_grupo(private.sp36_classificados,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.sp36_grupo(private.sp36_classificados,text,text) TO authenticated;
CREATE TABLE public.sp36_retrato_casos (
 dia date NOT NULL REFERENCES public.sp36_retratos_diarios(dia) ON DELETE CASCADE,
 chamado_id uuid NOT NULL, conferido boolean NOT NULL,cobranca boolean NOT NULL,
 PRIMARY KEY(dia,chamado_id)
);
CREATE INDEX sp36_retrato_casos_chamado ON public.sp36_retrato_casos(chamado_id,dia);
CREATE TABLE public.sp36_retrato_cobertura (
 dia date PRIMARY KEY REFERENCES public.sp36_retratos_diarios(dia) ON DELETE CASCADE
);
ALTER TABLE public.sp36_retrato_casos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sp36_retrato_cobertura ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sp36_retrato_casos,public.sp36_retrato_cobertura FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.sp36_retrato_casos,public.sp36_retrato_cobertura TO authenticated;
CREATE POLICY sp36_retrato_casos_admin ON public.sp36_retrato_casos FOR SELECT TO authenticated USING ((SELECT private.dashboard_admin()));
CREATE POLICY sp36_retrato_cobertura_admin ON public.sp36_retrato_cobertura FOR SELECT TO authenticated USING ((SELECT private.dashboard_admin()));
CREATE OR REPLACE FUNCTION private.sp36_retrato() RETURNS void LANGUAGE plpgsql SET search_path='' AS $$
DECLARE d date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date; ts timestamptz:=clock_timestamp();
BEGIN
 IF NOT pg_try_advisory_xact_lock(hashtextextended('sellerpro-sp36-retrato',0)) THEN RETURN; END IF;
 INSERT INTO public.sp36_retratos_diarios(dia,observado_em,dia_util,ativos,conferidos,cobrancas)
 VALUES(d,ts,private.sp34_dia_util(d),0,0,0)
 ON CONFLICT(dia) DO UPDATE SET observado_em=excluded.observado_em,dia_util=excluded.dia_util;
 DELETE FROM public.sp36_retrato_casos WHERE dia=d;
 INSERT INTO public.sp36_retrato_casos(dia,chamado_id,conferido,cobranca)
 SELECT d,id,conferido_hoje,cobranca_pendente FROM private.sp34_casos;
 UPDATE public.sp36_retratos_diarios x SET ativos=s.a,conferidos=s.c,cobrancas=s.b FROM
 (SELECT count(*)::int a,count(*) FILTER(WHERE conferido)::int c,count(*) FILTER(WHERE cobranca)::int b FROM public.sp36_retrato_casos WHERE dia=d) s WHERE x.dia=d;
 INSERT INTO public.sp36_retrato_cobertura VALUES(d) ON CONFLICT DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION private.sp36_retrato() FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.sp36_relatorio_v2(p_inicio date, p_fim date,p_situacao text DEFAULT 'geral',p_categoria text DEFAULT '',p_subcategoria text DEFAULT '')
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE v_hoje date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date; ini timestamptz; fim timestamptz; r jsonb;
BEGIN
 IF NOT (SELECT private.dashboard_admin()) THEN RAISE EXCEPTION 'Acesso administrativo necessário' USING ERRCODE='42501'; END IF;
 IF p_inicio IS NULL OR p_fim IS NULL OR p_fim<p_inicio OR p_fim-p_inicio>365 OR p_fim>v_hoje THEN RAISE EXCEPTION 'Período inválido (até 366 dias)' USING ERRCODE='22023';END IF;
 IF p_situacao IS NULL OR p_situacao NOT IN ('geral','ativos','encerrados','resolvidos') OR p_categoria IS NULL OR p_subcategoria IS NULL OR length(p_categoria)>2000 OR length(p_subcategoria)>100 OR (p_subcategoria<>'' AND p_categoria='') THEN RAISE EXCEPTION 'Recorte inválido' USING ERRCODE='22023'; END IF;
 ini:=p_inicio::timestamp AT TIME ZONE 'America/Sao_Paulo';fim:=(p_fim+1)::timestamp AT TIME ZONE 'America/Sao_Paulo';
 WITH recorte AS MATERIALIZED (SELECT * FROM private.sp36_recorte(p_situacao,p_categoria,p_subcategoria)),
 casos AS MATERIALIZED (
 SELECT c.id,c.status,c.criado_em,c.finalizado_em,c.categoria_id,c.categoria_caminho categoria,
 private.sp36_grupo(c,p_categoria,p_subcategoria) grupo,
 (c.criado_em>=ini AND c.criado_em<fim) abriu,
 (c.status='Finalizado' AND c.finalizado_em>=ini AND c.finalizado_em<fim) resolveu,
 (c.status='Desistência' AND c.finalizado_em>=ini AND c.finalizado_em<fim) desistiu,
 c.status IN ('Aguardando Amazon','Pendente Seller') ativo
 FROM recorte c
 ), dias AS (SELECT x::date dia FROM generate_series(p_inicio::timestamp,p_fim::timestamp,interval '1 day') x),
 abertura AS (SELECT (criado_em AT TIME ZONE 'America/Sao_Paulo')::date dia,count(*) total FROM casos WHERE abriu GROUP BY 1),
 resolucao AS (SELECT (finalizado_em AT TIME ZONE 'America/Sao_Paulo')::date dia,count(*) FILTER(WHERE resolveu) resolvidos,count(*) FILTER(WHERE desistiu) desistencias FROM casos WHERE resolveu OR desistiu GROUP BY 1),
 categorias AS (SELECT c.grupo,coalesce(a.caminho,min(rc.raiz_nome)) categoria,count(*) total,count(*) FILTER(WHERE abriu) recebidos,count(*) FILTER(WHERE resolveu) resolvidos,count(*) FILTER(WHERE desistiu) desistencias,count(*) FILTER(WHERE ativo) ativos,round(avg(extract(epoch FROM c.finalizado_em-c.criado_em)/86400) FILTER(WHERE resolveu AND c.finalizado_em>=c.criado_em),2) media_dias FROM casos c JOIN recorte rc ON rc.id=c.id LEFT JOIN private.sp36_arvore a ON a.id::text=c.grupo WHERE ativo OR resolveu OR desistiu GROUP BY c.grupo,a.caminho),
 prod AS (SELECT coalesce(u.nome,'Sem autoria registrada') analista,count(*) total FROM public.tratativas t LEFT JOIN public.usuarios u ON u.id=t.responsavel_id WHERE t.chamado_id IN (SELECT id FROM recorte) AND t.autor_tipo='Seller Pro' AND t.criado_em>=ini AND t.criado_em<fim GROUP BY t.responsavel_id,u.nome),
 ativos AS MATERIALIZED (SELECT a.* FROM private.sp34_casos a JOIN recorte r ON r.id=a.id),
 duracoes AS MATERIALIZED (SELECT id,dias_aberto::numeric dias,'ativo'::text tipo FROM ativos UNION ALL SELECT id,extract(epoch FROM finalizado_em-criado_em)/86400,CASE WHEN resolveu THEN 'resolvido' ELSE 'desistencia' END FROM casos WHERE (resolveu OR desistiu) AND finalizado_em>=criado_em),
 faixas AS (SELECT private.sp36_faixa(floor(dias)::int) faixa,count(*) total,count(*) FILTER(WHERE tipo='ativo') ativos,count(*) FILTER(WHERE tipo='resolvido') resolvidos,count(*) FILTER(WHERE tipo='desistencia') desistencias FROM duracoes GROUP BY 1),
 -- A resposta só é pareada com uma sequência anterior Seller Pro no MESMO ticket;
 -- registros sem ticket não podem provar vínculo da resposta.
 comunicacoes AS MATERIALIZED (
 SELECT t.id,t.chamado_id,t.ticket_zendesk_id,t.autor_tipo,t.criado_em,
 lag(t.autor_tipo) OVER w anterior,
 lag(t.criado_em) OVER w anterior_em
 FROM public.tratativas t WHERE t.chamado_id IN (SELECT id FROM recorte) AND t.autor_tipo IN ('Seller Pro','Amazon') AND t.criado_em<fim AND t.ticket_zendesk_id IS NOT NULL
 WINDOW w AS(PARTITION BY t.chamado_id,t.ticket_zendesk_id ORDER BY t.criado_em,t.id)
 ), intervalos AS (
 SELECT criado_em,autor_tipo,anterior,extract(epoch FROM criado_em-anterior_em)/86400 dias,
 ((criado_em AT TIME ZONE 'America/Sao_Paulo')::date-(anterior_em AT TIME ZONE 'America/Sao_Paulo')::date) dias_calendario
 FROM comunicacoes WHERE criado_em>=ini AND anterior_em IS NOT NULL
 ), respostas AS (SELECT dias FROM intervalos WHERE autor_tipo='Amazon' AND anterior='Seller Pro'),
 fluxo AS (SELECT d.dia,coalesce(a.total,0) recebidos,coalesce(b.resolvidos,0) resolvidos,coalesce(b.desistencias,0) desistencias FROM dias d LEFT JOIN abertura a USING(dia) LEFT JOIN resolucao b USING(dia)),
 retratos AS (
 SELECT x.dia,x.observado_em,x.dia_util,x.ativos,x.conferidos,x.cobrancas FROM public.sp36_retratos_diarios x WHERE x.dia BETWEEN p_inicio AND p_fim AND x.dia<>v_hoje AND p_situacao='geral' AND p_categoria='' AND p_subcategoria=''
 UNION ALL SELECT x.dia,x.observado_em,x.dia_util,count(rc.chamado_id)::integer,count(rc.chamado_id) FILTER(WHERE rc.conferido)::integer,count(rc.chamado_id) FILTER(WHERE rc.cobranca)::integer FROM public.sp36_retratos_diarios x JOIN public.sp36_retrato_cobertura cv ON cv.dia=x.dia LEFT JOIN public.sp36_retrato_casos rc ON rc.dia=x.dia AND rc.chamado_id IN (SELECT id FROM recorte) WHERE x.dia BETWEEN p_inicio AND p_fim AND x.dia<>v_hoje AND NOT (p_situacao='geral' AND p_categoria='' AND p_subcategoria='') GROUP BY x.dia,x.observado_em,x.dia_util
 UNION ALL SELECT v_hoje,now(),private.sp34_dia_util(v_hoje),count(*)::integer,count(*) FILTER(WHERE conferido_hoje)::integer,count(*) FILTER(WHERE cobranca_pendente)::integer FROM ativos HAVING v_hoje BETWEEN p_inicio AND p_fim
 )
 SELECT jsonb_build_object('inicio',p_inicio,'fim',p_fim,'hoje',v_hoje,'gerado_em',now(),
 'recebidos',(SELECT count(*) FROM casos WHERE abriu),'resolvidos',(SELECT count(*) FROM casos WHERE resolveu),'desistencias',(SELECT count(*) FROM casos WHERE desistiu),
 'media_resolucao',(SELECT round(avg(extract(epoch FROM finalizado_em-criado_em)/86400),2) FROM casos WHERE resolveu AND finalizado_em>=criado_em),
 'amostra_resolucao',(SELECT count(*) FROM casos WHERE resolveu AND finalizado_em>=criado_em),
 'ativos_agora',(SELECT count(*) FROM ativos),'cobrancas_agora',(SELECT count(*) FROM ativos WHERE cobranca_pendente),
 'enviadas',(SELECT coalesce(sum(total),0) FROM prod),'recebidas_amazon',(SELECT count(*) FROM public.tratativas WHERE chamado_id IN (SELECT id FROM recorte) AND autor_tipo='Amazon' AND criado_em>=ini AND criado_em<fim),
 'resposta_media',(SELECT round(avg(dias),2) FROM respostas),'resposta_mediana',(SELECT round((percentile_cont(0.5) WITHIN GROUP(ORDER BY dias))::numeric,2) FROM respostas),'resposta_max',(SELECT round(max(dias),2) FROM respostas),'resposta_amostra',(SELECT count(*) FROM respostas),
 'intervalos',(SELECT count(*) FROM intervalos),'intervalos_ate5',(SELECT count(*) FROM intervalos WHERE dias_calendario<=5),
 'fluxo',(SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY dia),'[]') FROM fluxo x),
 'categorias',(SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY total DESC,categoria),'[]') FROM categorias x),
 'produtividade',(SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY total DESC,analista),'[]') FROM prod x),
 'faixas',(SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY faixa),'[]') FROM faixas x),
 'retratos',(SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY dia),'[]') FROM retratos x),
 'dias_uteis_periodo',(SELECT count(*) FROM dias WHERE private.sp34_dia_util(dia)),
 'dias_uteis_observados',(SELECT count(*) FROM retratos WHERE dia_util),
 'historico_desde',CASE WHEN p_situacao='geral' AND p_categoria='' AND p_subcategoria='' THEN (SELECT min(dia) FROM public.sp36_retratos_diarios) ELSE (SELECT min(dia) FROM public.sp36_retrato_cobertura) END,
 'situacao',p_situacao,'categoria_filtro',p_categoria,'subcategoria_filtro',p_subcategoria,
 'idade_media',(SELECT round(avg(dias),2) FROM duracoes),'idade_amostra',(SELECT count(*) FROM duracoes),
 'media_ativos',(SELECT round(avg(dias),2) FROM duracoes WHERE tipo='ativo'),'amostra_ativos',(SELECT count(*) FROM duracoes WHERE tipo='ativo'),
 'opcoes',(SELECT coalesce(jsonb_agg(to_jsonb(z) ORDER BY z.caminho),'[]') FROM (SELECT id::text chave,raiz::text raiz,caminho,parent_id::text pai,nome FROM private.sp36_arvore UNION ALL SELECT DISTINCT raiz_chave,raiz_chave,raiz_nome,NULL::text,raiz_nome FROM private.sp36_classificados WHERE trilha IS NULL) z),
 'conferencias_previstas',(SELECT sum(ativos) FROM retratos WHERE dia_util),
 'conferencias_realizadas',(SELECT sum(conferidos) FROM retratos WHERE dia_util),
 'sem_data_encerramento',(SELECT count(*) FROM casos WHERE status IN ('Finalizado','Desistência') AND finalizado_em IS NULL)
 ) INTO r;RETURN r;
END $function$;
CREATE OR REPLACE FUNCTION public.sp36_detalhes_v2(p_inicio date, p_fim date, p_tipo text, p_valor text DEFAULT ''::text, p_pagina integer DEFAULT 0,p_situacao text DEFAULT 'geral',p_categoria text DEFAULT '',p_subcategoria text DEFAULT '')
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE hoje date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date;ini timestamptz;fim timestamptz;r jsonb;
BEGIN
 IF NOT (SELECT private.dashboard_admin()) THEN RAISE EXCEPTION 'Acesso administrativo necessário' USING ERRCODE='42501';END IF;
 IF p_inicio IS NULL OR p_fim IS NULL OR p_fim<p_inicio OR p_fim-p_inicio>365 OR p_fim>hoje OR coalesce(p_pagina,-1) NOT BETWEEN 0 AND 20000 OR p_tipo IS NULL OR p_tipo NOT IN ('recebidos','resolvidos','desistencias','ativos','cobrancas','faixa','categoria') OR length(coalesce(p_valor,''))>2000 THEN RAISE EXCEPTION 'Filtro inválido' USING ERRCODE='22023';END IF;
 IF p_situacao IS NULL OR p_situacao NOT IN ('geral','ativos','encerrados','resolvidos') OR p_categoria IS NULL OR p_subcategoria IS NULL OR length(p_categoria)>2000 OR length(p_subcategoria)>100 OR (p_subcategoria<>'' AND p_categoria='') THEN RAISE EXCEPTION 'Recorte inválido' USING ERRCODE='22023'; END IF;
 ini:=p_inicio::timestamp AT TIME ZONE 'America/Sao_Paulo';fim:=(p_fim+1)::timestamp AT TIME ZONE 'America/Sao_Paulo';
 WITH dados AS MATERIALIZED (
 SELECT c.id,c.titulo,c.status,c.criado_em,c.finalizado_em,c.categoria_caminho categoria,
 private.sp36_grupo(c,p_categoria,p_subcategoria) grupo,
 CASE WHEN a.id IS NOT NULL THEN a.dias_aberto WHEN c.finalizado_em>=c.criado_em THEN floor(extract(epoch FROM c.finalizado_em-c.criado_em)/86400)::integer END dias_aberto,
 a.cobranca_pendente,a.id IS NOT NULL ativo
 FROM private.sp36_recorte(p_situacao,p_categoria,p_subcategoria) c LEFT JOIN private.sp34_casos a ON a.id=c.id
 ), f AS MATERIALIZED (
 SELECT * FROM dados WHERE CASE p_tipo WHEN 'recebidos' THEN criado_em>=ini AND criado_em<fim WHEN 'resolvidos' THEN status='Finalizado' AND finalizado_em>=ini AND finalizado_em<fim WHEN 'desistencias' THEN status='Desistência' AND finalizado_em>=ini AND finalizado_em<fim WHEN 'ativos' THEN ativo WHEN 'cobrancas' THEN cobranca_pendente WHEN 'faixa' THEN (ativo OR (status IN ('Finalizado','Desistência') AND finalizado_em>=ini AND finalizado_em<fim)) AND private.sp36_faixa(dias_aberto)=p_valor WHEN 'categoria' THEN grupo=p_valor AND (ativo OR (status IN ('Finalizado','Desistência') AND finalizado_em>=ini AND finalizado_em<fim)) ELSE false END
 )
 SELECT jsonb_build_object('total',(SELECT count(*) FROM f),'registros',(SELECT coalesce(jsonb_agg(to_jsonb(z)||jsonb_build_object('tickets',coalesce((SELECT jsonb_agg(t.ticket_id ORDER BY t.criado_em DESC,t.id DESC) FROM public.tickets_zendesk t WHERE t.chamado_id=z.id),'[]')) ORDER BY z.criado_em DESC,z.id),'[]') FROM (SELECT * FROM f ORDER BY criado_em DESC,id OFFSET p_pagina*50 LIMIT 50) z)) INTO r;RETURN r;
END $function$;
REVOKE ALL ON FUNCTION public.sp36_relatorio_v2(date,date,text,text,text),public.sp36_detalhes_v2(date,date,text,text,integer,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sp36_relatorio_v2(date,date,text,text,text),public.sp36_detalhes_v2(date,date,text,text,integer,text,text,text) TO authenticated;
SELECT private.sp36_retrato();
NOTIFY pgrst,'reload schema';