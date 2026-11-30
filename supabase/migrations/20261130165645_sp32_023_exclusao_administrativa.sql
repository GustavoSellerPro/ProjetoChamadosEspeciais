SET LOCAL lock_timeout='5s';
DO $migration$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['sellers','lojas_amazon','chamados'] LOOP
  IF NOT EXISTS(SELECT 1 FROM pg_class WHERE oid=to_regclass('public.'||t) AND relrowsecurity)
   OR NOT EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename=t AND policyname='sp28_apenas_admin' AND permissive='RESTRICTIVE' AND cmd='ALL' AND 'authenticated'=ANY(roles))
   OR NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid=to_regclass('public.'||t) AND tgname='sp32_audit_change' AND tgenabled='O') THEN
   RAISE EXCEPTION 'Proteção ou auditoria ausente em %',t;
  END IF;
  IF EXISTS(SELECT 1 FROM pg_constraint WHERE contype='f' AND confrelid=to_regclass('public.'||t) AND confdeltype NOT IN ('a','r')) THEN RAISE EXCEPTION 'Dependência com exclusão automática em %',t; END IF;
  EXECUTE format('REVOKE DELETE ON public.%I FROM PUBLIC,anon',t);
  EXECUTE format('GRANT DELETE ON public.%I TO authenticated',t);
  EXECUTE format('DROP POLICY IF EXISTS sp32_admin_delete ON public.%I',t);
  EXECUTE format('CREATE POLICY sp32_admin_delete ON public.%I FOR DELETE TO authenticated USING ((SELECT private.dashboard_admin()))',t);
 END LOOP;
END;
$migration$;
NOTIFY pgrst,'reload schema';