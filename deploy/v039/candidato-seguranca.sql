-- CANDIDATO, NÃO EXECUTADO. Fora da pasta de migrações automáticas.
-- Aplicar exclusivamente depois de backup/restauração verificados e ensaio isolado.
-- Manter o event trigger automático de RLS; apenas revogar chamadas diretas.
BEGIN;
SET LOCAL lock_timeout='5s';
REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC,anon,authenticated;
ALTER FUNCTION public.set_chamado_atualizado_em() SET search_path = pg_catalog;
DO $$ BEGIN
 IF has_function_privilege('anon','public.rls_auto_enable()','EXECUTE') OR has_function_privilege('authenticated','public.rls_auto_enable()','EXECUTE') THEN
   RAISE EXCEPTION 'Privilégios não corrigidos';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid='public.set_chamado_atualizado_em()'::regprocedure AND 'search_path=pg_catalog'=ANY(proconfig)) THEN
   RAISE EXCEPTION 'search_path não corrigido';
 END IF;
END $$;
COMMIT;
