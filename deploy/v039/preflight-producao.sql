-- v0.39 — consulta de leitura apenas. Não altera nenhuma tabela.
-- Executar na produção ANTES de preparar o backup e antes da migração.
SELECT jsonb_build_object(
 'tabelas_publicas',(SELECT count(*) FROM pg_tables WHERE schemaname='public'),
 'perfis',(SELECT count(*) FROM public.usuarios),
 'auth_users',(SELECT count(*) FROM auth.users),
 'admins_ativos',(SELECT count(*) FROM public.usuarios u JOIN auth.users a ON a.id=u.id WHERE u.cargo='admin' AND u.ativo AND NOT u.precisa_trocar_senha),
 'perfis_sem_auth',(SELECT count(*) FROM public.usuarios u LEFT JOIN auth.users a ON a.id=u.id WHERE a.id IS NULL),
 'auth_sem_perfil',(SELECT count(*) FROM auth.users a LEFT JOIN public.usuarios u ON u.id=a.id WHERE u.id IS NULL),
 'sellers',(SELECT count(*) FROM public.sellers),
 'chamados',(SELECT count(*) FROM public.chamados),
 'tickets',(SELECT count(*) FROM public.tickets_zendesk),
 'mensagens',(SELECT count(*) FROM public.mensagens),
 'anexos',(SELECT count(*) FROM public.anexos),
 'atividades',(SELECT count(*) FROM public.atividades),
 'storage_objects',(SELECT count(*) FROM storage.objects),
 'tabelas_sem_rls',(SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p') AND NOT c.relrowsecurity)
) AS preflight;
