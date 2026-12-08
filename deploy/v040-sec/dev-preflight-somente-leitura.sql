-- v0.40-SEC: preflight do DEV legado. Somente leitura; sem dados individuais.
-- Antes da instalacao: conferir projeto no Dashboard e possuir backup externo validado.
BEGIN READ ONLY;
SET LOCAL statement_timeout='15s';
WITH legacy AS (
 SELECT count(*) AS total, count(*) FILTER(WHERE c.relrowsecurity) AS rls
 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname='public' AND c.relkind IN ('r','p')
), profiles AS (
 SELECT count(*) AS total,
 count(*) FILTER(WHERE u.ativo IS TRUE AND u.cargo='admin' AND u.precisa_trocar_senha IS FALSE) AS active_admins,
 count(*) FILTER(WHERE u.cargo IS NULL OR u.cargo NOT IN ('admin','usuario') OR u.ativo IS NULL OR u.criado_em IS NULL) AS incompatible,
 count(*) FILTER(WHERE a.id IS NULL) AS orphan_profiles
 FROM public.usuarios u LEFT JOIN auth.users a ON a.id=u.id
), data_counts AS (
 SELECT (SELECT count(*) FROM public.sellers)+(SELECT count(*) FROM public.chamados)
 +(SELECT count(*) FROM public.tickets_zendesk)+(SELECT count(*) FROM public.mensagens)
 +(SELECT count(*) FROM public.anexos)+(SELECT count(*) FROM public.atividades) AS operational_rows
)
SELECT jsonb_build_object(
 'legacy_schema_matches',legacy.total=7 AND legacy.rls=7 AND to_regclass('public.entradas_forms') IS NULL,
 'public_tables',legacy.total,'rls_tables',legacy.rls,
 'profiles',profiles.total,'active_admins',profiles.active_admins,
 'incompatible_profiles',profiles.incompatible,'orphan_profiles',profiles.orphan_profiles,
 'auth_accounts',(SELECT count(*) FROM auth.users),
 'active_sessions',(SELECT count(*) FROM auth.sessions WHERE not_after IS NULL OR not_after>now()),
 'operational_rows',data_counts.operational_rows,
 'storage_objects',(SELECT count(*) FROM storage.objects),
 'storage_buckets',(SELECT count(*) FROM storage.buckets),
 'cron_installed',EXISTS(SELECT 1 FROM pg_extension WHERE extname='pg_cron'),
 'temporary_schemas',(SELECT count(*) FROM pg_namespace WHERE left(nspname,5)='sp40_'),
 'backup_verified_manually',false,
 'eligible_for_preparation_only',legacy.total=7 AND legacy.rls=7 AND to_regclass('public.entradas_forms') IS NULL AND profiles.active_admins>0 AND profiles.incompatible=0 AND profiles.orphan_profiles=0 AND data_counts.operational_rows=0
) AS preflight
FROM legacy CROSS JOIN profiles CROSS JOIN data_counts;
ROLLBACK;
