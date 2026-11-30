SET LOCAL lock_timeout='5s';
DO $guard$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['sellers','lojas_amazon','chamados'] LOOP
  IF NOT EXISTS (SELECT 1 FROM pg_class WHERE oid=to_regclass('public.'||t) AND relrowsecurity)
   OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename=t AND policyname='sp28_apenas_admin' AND permissive='RESTRICTIVE' AND cmd='ALL' AND 'authenticated'=ANY(roles))
   OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid=to_regclass('public.'||t) AND tgname='sp32_audit_change' AND tgenabled='O') THEN
    RAISE EXCEPTION 'Proteção de acesso ou auditoria ausente: %',t;
  END IF;
 END LOOP;
END $guard$;
-- O único FK que removia o vínculo automaticamente passa a bloquear a exclusão.
ALTER TABLE public.formularios_recebidos DROP CONSTRAINT formularios_recebidos_chamado_id_fkey;
ALTER TABLE public.formularios_recebidos ADD CONSTRAINT formularios_recebidos_chamado_id_fkey FOREIGN KEY(chamado_id) REFERENCES public.chamados(id) ON DELETE RESTRICT;
DO $policies$
DECLARE t text;
BEGIN
 IF EXISTS(SELECT 1 FROM pg_constraint WHERE contype='f' AND confrelid IN ('public.sellers'::regclass,'public.lojas_amazon'::regclass,'public.chamados'::regclass) AND confdeltype NOT IN ('a','r')) THEN
  RAISE EXCEPTION 'Há vínculo com exclusão automática; revisão necessária';
 END IF;
 FOREACH t IN ARRAY ARRAY['sellers','lojas_amazon','chamados'] LOOP
  EXECUTE format('REVOKE DELETE ON public.%I FROM PUBLIC,anon',t);
  EXECUTE format('GRANT DELETE ON public.%I TO authenticated',t);
  EXECUTE format('DROP POLICY IF EXISTS sp32_admin_delete ON public.%I',t);
  EXECUTE format('CREATE POLICY sp32_admin_delete ON public.%I FOR DELETE TO authenticated USING ((SELECT private.dashboard_admin()))',t);
  EXECUTE format('DROP POLICY IF EXISTS sp32_admin_delete_guard ON public.%I',t);
  EXECUTE format('CREATE POLICY sp32_admin_delete_guard ON public.%I AS RESTRICTIVE FOR DELETE TO authenticated USING ((SELECT private.dashboard_admin()))',t);
 END LOOP;
END $policies$;
NOTIFY pgrst,'reload schema';