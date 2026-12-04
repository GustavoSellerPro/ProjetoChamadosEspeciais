CREATE OR REPLACE FUNCTION private.sp39_atualizar_agora()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE r jsonb;
BEGIN
 IF NOT (SELECT private.dashboard_admin()) THEN RAISE EXCEPTION 'Acesso administrativo necessário' USING ERRCODE='42501'; END IF;
 IF NOT pg_try_advisory_xact_lock(hashtextextended('sellerpro-sp35-automacoes',0)) OR NOT pg_try_advisory_xact_lock(hashtextextended('sellerpro-sp36-retrato',0)) THEN RETURN jsonb_build_object('estado','ocupado'); END IF;
 IF EXISTS(SELECT 1 FROM public.sp35_execucoes WHERE estado='sucesso' AND iniciado_em>clock_timestamp()-interval '60 seconds') THEN RETURN jsonb_build_object('estado','recente'); END IF;
 r:=private.sp35_executar();
 IF r->>'estado'<>'sucesso' THEN RETURN r; END IF;
 PERFORM private.sp36_retrato();
 RETURN r||jsonb_build_object('retrato_atualizado',true);
END $$;
CREATE OR REPLACE FUNCTION public.sp39_atualizar_agora()
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path TO '' AS $$ SELECT private.sp39_atualizar_agora(); $$;
REVOKE ALL ON FUNCTION private.sp39_atualizar_agora(),public.sp39_atualizar_agora() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.sp39_atualizar_agora(),public.sp39_atualizar_agora() TO authenticated;
-- cron.timezone GMT, 11:00–20:30 UTC = 08:00–17:30 em Brasília (UTC-3).
-- A alteração não modifica o estado ativo/inativo dos jobs.
DO $$
BEGIN
 IF current_setting('cron.timezone',true) NOT IN ('GMT','UTC','Etc/UTC') THEN RAISE EXCEPTION 'Fuso cron não homologado'; END IF;
 IF (SELECT count(*) FROM cron.job WHERE jobname IN('sellerpro-sp35-automacoes','sellerpro-sp36-retratos'))<>2 THEN RAISE EXCEPTION 'Agendamentos divergentes'; END IF;
 PERFORM cron.alter_job(jobid,schedule:='0,30 11-20 * * 1-5') FROM cron.job WHERE jobname IN('sellerpro-sp35-automacoes','sellerpro-sp36-retratos');
END $$;
