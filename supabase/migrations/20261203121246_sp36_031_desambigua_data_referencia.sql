CREATE OR REPLACE FUNCTION public.sp36_relatorio(p_inicio date, p_fim date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE v_hoje date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date; ini timestamptz; fim timestamptz; r jsonb;
BEGIN
 IF NOT (SELECT private.dashboard_admin()) THEN RAISE EXCEPTION 'Acesso administrativo necessário' USING ERRCODE='42501'; END IF;
 IF p_inicio IS NULL OR p_fim IS NULL OR p_fim<p_inicio OR p_fim-p_inicio>365 OR p_fim>v_hoje THEN RAISE EXCEPTION 'Período inválido (até 366 dias)' USING ERRCODE='22023';END IF;
 ini:=p_inicio::timestamp AT TIME ZONE 'America/Sao_Paulo';fim:=(p_fim+1)::timestamp AT TIME ZONE 'America/Sao_Paulo';
 WITH RECURSIVE cat AS (
 SELECT id,nome::text caminho,ARRAY[id] trilha FROM public.categorias_amazon WHERE parent_id IS NULL
 UNION ALL SELECT c.id,cat.caminho||' / '||c.nome,cat.trilha||c.id FROM public.categorias_amazon c JOIN cat ON c.parent_id=cat.id WHERE NOT c.id=ANY(cat.trilha) AND cardinality(cat.trilha)<20
 ), casos AS MATERIALIZED (
 SELECT c.id,c.status,c.criado_em,c.finalizado_em,c.categoria_id,coalesce(cat.caminho,nullif(c.categoria,''),'Não definida') categoria,
 (c.criado_em>=ini AND c.criado_em<fim) abriu,
 (c.status='Finalizado' AND c.finalizado_em>=ini AND c.finalizado_em<fim) resolveu,
 (c.status='Desistência' AND c.finalizado_em>=ini AND c.finalizado_em<fim) desistiu
 FROM public.chamados c LEFT JOIN cat ON cat.id=c.categoria_id
 ), dias AS (SELECT x::date dia FROM generate_series(p_inicio::timestamp,p_fim::timestamp,interval '1 day') x),
 abertura AS (SELECT (criado_em AT TIME ZONE 'America/Sao_Paulo')::date dia,count(*) total FROM casos WHERE abriu GROUP BY 1),
 resolucao AS (SELECT (finalizado_em AT TIME ZONE 'America/Sao_Paulo')::date dia,count(*) FILTER(WHERE resolveu) resolvidos,count(*) FILTER(WHERE desistiu) desistencias FROM casos WHERE resolveu OR desistiu GROUP BY 1),
 categorias AS (SELECT categoria,count(*) FILTER(WHERE abriu) recebidos,count(*) FILTER(WHERE resolveu) resolvidos,round(avg(extract(epoch FROM finalizado_em-criado_em)/86400) FILTER(WHERE resolveu AND finalizado_em>=criado_em),2) media_dias FROM casos WHERE abriu OR resolveu GROUP BY categoria),
 prod AS (SELECT coalesce(u.nome,'Sem autoria registrada') analista,count(*) total FROM public.tratativas t LEFT JOIN public.usuarios u ON u.id=t.responsavel_id WHERE t.autor_tipo='Seller Pro' AND t.criado_em>=ini AND t.criado_em<fim GROUP BY t.responsavel_id,u.nome),
 ativos AS MATERIALIZED (SELECT * FROM private.sp34_casos),
 faixas AS (SELECT private.sp36_faixa(dias_aberto) faixa,count(*) total FROM ativos GROUP BY 1),
 -- A resposta só é pareada com uma sequência anterior Seller Pro no MESMO ticket;
 -- registros sem ticket não podem provar vínculo da resposta.
 comunicacoes AS MATERIALIZED (
 SELECT t.id,t.chamado_id,t.ticket_zendesk_id,t.autor_tipo,t.criado_em,
 lag(t.autor_tipo) OVER w anterior,
 lag(t.criado_em) OVER w anterior_em
 FROM public.tratativas t WHERE t.autor_tipo IN ('Seller Pro','Amazon') AND t.criado_em<fim AND t.ticket_zendesk_id IS NOT NULL
 WINDOW w AS(PARTITION BY t.chamado_id,t.ticket_zendesk_id ORDER BY t.criado_em,t.id)
 ), intervalos AS (
 SELECT criado_em,autor_tipo,anterior,extract(epoch FROM criado_em-anterior_em)/86400 dias,
 ((criado_em AT TIME ZONE 'America/Sao_Paulo')::date-(anterior_em AT TIME ZONE 'America/Sao_Paulo')::date) dias_calendario
 FROM comunicacoes WHERE criado_em>=ini AND anterior_em IS NOT NULL
 ), respostas AS (SELECT dias FROM intervalos WHERE autor_tipo='Amazon' AND anterior='Seller Pro'),
 fluxo AS (SELECT d.dia,coalesce(a.total,0) recebidos,coalesce(b.resolvidos,0) resolvidos,coalesce(b.desistencias,0) desistencias FROM dias d LEFT JOIN abertura a USING(dia) LEFT JOIN resolucao b USING(dia)),
 retratos AS (
 SELECT x.dia,x.observado_em,x.dia_util,x.ativos,x.conferidos,x.cobrancas FROM public.sp36_retratos_diarios x WHERE x.dia BETWEEN p_inicio AND p_fim AND x.dia<>v_hoje
 UNION ALL SELECT v_hoje,now(),private.sp34_dia_util(v_hoje),count(*)::integer,count(*) FILTER(WHERE conferido_hoje)::integer,count(*) FILTER(WHERE cobranca_pendente)::integer FROM ativos HAVING v_hoje BETWEEN p_inicio AND p_fim
 )
 SELECT jsonb_build_object('inicio',p_inicio,'fim',p_fim,'hoje',v_hoje,'gerado_em',now(),
 'recebidos',(SELECT count(*) FROM casos WHERE abriu),'resolvidos',(SELECT count(*) FROM casos WHERE resolveu),'desistencias',(SELECT count(*) FROM casos WHERE desistiu),
 'media_resolucao',(SELECT round(avg(extract(epoch FROM finalizado_em-criado_em)/86400),2) FROM casos WHERE resolveu AND finalizado_em>=criado_em),
 'amostra_resolucao',(SELECT count(*) FROM casos WHERE resolveu AND finalizado_em>=criado_em),
 'ativos_agora',(SELECT count(*) FROM ativos),'cobrancas_agora',(SELECT count(*) FROM ativos WHERE cobranca_pendente),
 'enviadas',(SELECT coalesce(sum(total),0) FROM prod),'recebidas_amazon',(SELECT count(*) FROM public.tratativas WHERE autor_tipo='Amazon' AND criado_em>=ini AND criado_em<fim),
 'resposta_media',(SELECT round(avg(dias),2) FROM respostas),'resposta_mediana',(SELECT round((percentile_cont(0.5) WITHIN GROUP(ORDER BY dias))::numeric,2) FROM respostas),'resposta_max',(SELECT round(max(dias),2) FROM respostas),'resposta_amostra',(SELECT count(*) FROM respostas),
 'intervalos',(SELECT count(*) FROM intervalos),'intervalos_ate5',(SELECT count(*) FROM intervalos WHERE dias_calendario<=5),
 'fluxo',(SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY dia),'[]') FROM fluxo x),
 'categorias',(SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY recebidos DESC,categoria),'[]') FROM categorias x),
 'produtividade',(SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY total DESC,analista),'[]') FROM prod x),
 'faixas',(SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY faixa),'[]') FROM faixas x),
 'retratos',(SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY dia),'[]') FROM retratos x),
 'dias_uteis_periodo',(SELECT count(*) FROM dias WHERE private.sp34_dia_util(dia)),
 'dias_uteis_observados',(SELECT count(*) FROM retratos WHERE dia_util),
 'historico_desde',(SELECT min(dia) FROM public.sp36_retratos_diarios),
 'conferencias_previstas',(SELECT sum(ativos) FROM retratos WHERE dia_util),
 'conferencias_realizadas',(SELECT sum(conferidos) FROM retratos WHERE dia_util),
 'sem_data_encerramento',(SELECT count(*) FROM casos WHERE status IN ('Finalizado','Desistência') AND finalizado_em IS NULL)
 ) INTO r;RETURN r;
END $function$
;
NOTIFY pgrst,'reload schema';