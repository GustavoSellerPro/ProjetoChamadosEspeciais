SET LOCAL lock_timeout='5s';
DO $check$ BEGIN
 IF EXISTS (SELECT 1 FROM public.entradas_forms WHERE origem_tipo='novo' AND resposta_em IS NOT NULL GROUP BY split_part(origem_id,':',2),split_part(origem_id,':',3),resposta_em HAVING count(*)>1) THEN RAISE EXCEPTION 'Existem conflitos temporais; revisão manual necessária'; END IF;
END $check$;
CREATE UNIQUE INDEX IF NOT EXISTS sp32_forms_origem_data_uidx ON public.entradas_forms (split_part(origem_id,':',2),split_part(origem_id,':',3),resposta_em) WHERE origem_tipo='novo' AND resposta_em IS NOT NULL;
CREATE INDEX IF NOT EXISTS sp32_forms_data_idx ON public.entradas_forms (resposta_em) WHERE origem_tipo='novo';
NOTIFY pgrst,'reload schema';