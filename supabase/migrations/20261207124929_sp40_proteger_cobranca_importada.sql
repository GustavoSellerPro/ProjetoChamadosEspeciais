ALTER TABLE public.chamados ADD COLUMN sp40_revisar_comunicacao boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.chamados.sp40_revisar_comunicacao IS 'Importação: aguarda registro de comunicação real (Amazon ou Seller Pro) antes de calcular cobrança; não altera status.';
CREATE OR REPLACE VIEW private.sp34_casos WITH (security_invoker=true) AS  WITH base AS (
         SELECT c.id,
            c.titulo,
            c.status,
            c.sp40_revisar_comunicacao,
            c.criado_em,
            COALESCE(c.sp34_reaberto_em, c.criado_em) AS ciclo,
            (now() AT TIME ZONE 'America/Sao_Paulo'::text)::date AS hoje,
            t.criado_em AS ultima_tratativa,
            t.autor_tipo AS ultima_origem,
            u.nome AS ultimo_analista,
            GREATEST(t.criado_em, k.ultima_resposta, k.ultima_cobranca) AS ultima_comunicacao,
            k.ultimo_ticket,
            r.dia AS ultima_conferencia,
            r.conferido_em,
            ru.nome AS conferido_por
           FROM chamados c
             LEFT JOIN LATERAL ( SELECT a.criado_em,
                    a.autor_tipo,
                    a.responsavel_id
                   FROM tratativas a
                  WHERE a.chamado_id = c.id AND (a.autor_tipo = ANY (ARRAY['Amazon'::text, 'Seller Pro'::text])) AND a.criado_em <= now()
                  ORDER BY a.criado_em DESC, a.id DESC
                 LIMIT 1) t ON true
             LEFT JOIN usuarios u ON u.id = t.responsavel_id
             LEFT JOIN LATERAL ( SELECT max(k_1.criado_em) FILTER (WHERE k_1.criado_em <= now()) AS ultimo_ticket,
                    max(k_1.ultima_resposta_amazon) FILTER (WHERE k_1.ultima_resposta_amazon <= now()) AS ultima_resposta,
                    max(k_1.ultima_cobranca) FILTER (WHERE k_1.ultima_cobranca <= now()) AS ultima_cobranca
                   FROM tickets_zendesk k_1
                  WHERE k_1.chamado_id = c.id) k ON true
             LEFT JOIN LATERAL ( SELECT a.dia,
                    a.conferido_em,
                    a.ator_id
                   FROM sp34_conferencias a
                  WHERE a.chamado_id = c.id
                  ORDER BY a.dia DESC
                 LIMIT 1) r ON true
             LEFT JOIN usuarios ru ON ru.id = r.ator_id
          WHERE c.status = ANY (ARRAY['Aguardando Amazon'::text, 'Pendente Seller'::text])
        ), calc AS (
         SELECT b.id,
            b.titulo,
            b.status,
            b.criado_em,
            b.ciclo,
            b.hoje,
            b.ultima_tratativa,
            b.ultima_origem,
            b.ultimo_analista,
            b.ultima_comunicacao,
            b.ultimo_ticket,
            b.ultima_conferencia,
            b.conferido_em,
            b.conferido_por,
            private.sp34_dia_util(b.hoje) AS dia_util,
            GREATEST(0, b.hoje - (b.criado_em AT TIME ZONE 'America/Sao_Paulo'::text)::date) AS dias_aberto,
                CASE
                    WHEN b.status = 'Aguardando Amazon'::text AND b.sp40_revisar_comunicacao AND b.ultima_comunicacao IS NULL THEN NULL::date
                    WHEN b.status = 'Aguardando Amazon'::text THEN (GREATEST(b.ciclo, COALESCE(b.ultima_comunicacao, b.ultimo_ticket, b.criado_em)) AT TIME ZONE 'America/Sao_Paulo'::text)::date + 5
                    ELSE NULL::date
                END AS proxima_cobranca,
                CASE
                    WHEN b.status = 'Aguardando Amazon'::text AND b.sp40_revisar_comunicacao AND b.ultima_comunicacao IS NULL THEN 'Importado: confirmar última comunicação antes da cobrança'::text
                    WHEN b.ultima_comunicacao IS NULL THEN 'Sem comunicação registrada; referência inicial'::text
                    WHEN b.ultima_comunicacao < b.ciclo THEN 'Referência: reabertura'::text
                    ELSE 'Última comunicação registrada'::text
                END AS base_cobranca
           FROM base b
        )
 SELECT id,
    titulo,
    status,
    criado_em,
    ciclo,
    hoje,
    ultima_tratativa,
    ultima_origem,
    ultimo_analista,
    ultima_comunicacao,
    ultimo_ticket,
    ultima_conferencia,
    conferido_em,
    conferido_por,
    dia_util,
    dias_aberto,
    proxima_cobranca,
    base_cobranca,
    COALESCE(ultima_conferencia = hoje, false) AS conferido_hoje,
    dia_util AND NOT COALESCE(ultima_conferencia = hoje, false) AS conferencia_pendente,
    COALESCE(proxima_cobranca <= hoje, false) AS cobranca_pendente,
    dias_aberto >= 30 AS antigo
   FROM calc;
