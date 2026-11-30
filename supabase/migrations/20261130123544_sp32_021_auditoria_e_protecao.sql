SET LOCAL lock_timeout='5s';
DO $pre$
DECLARE t text;
BEGIN
 IF to_regprocedure('private.dashboard_admin()') IS NULL THEN RAISE EXCEPTION 'Proteção 018 ausente'; END IF;
 FOREACH t IN ARRAY ARRAY['sellers','lojas_amazon','chamados','tickets_zendesk','tratativas','anexos_chamados','categorias_amazon','entradas_forms'] LOOP
  IF NOT EXISTS (SELECT 1 FROM pg_class c WHERE c.oid=to_regclass('public.'||t) AND c.relrowsecurity)
   OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename=t AND policyname='sp28_apenas_admin' AND permissive='RESTRICTIVE' AND cmd='ALL' AND 'authenticated'=ANY(roles)) THEN
   RAISE EXCEPTION 'Proteção 018 ausente em %',t;
  END IF;
 END LOOP;
 IF NOT EXISTS(SELECT 1 FROM pg_class WHERE oid=to_regclass('public.usuarios') AND relrowsecurity)
 OR NOT EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='usuarios' AND policyname='sp28_perfil_editar' AND permissive='RESTRICTIVE') THEN RAISE EXCEPTION 'Proteção de perfis ausente'; END IF;
 IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='chamados' AND column_name='ids_chamados_seller_central' AND data_type='text') THEN RAISE EXCEPTION 'Coluna Seller Central ausente'; END IF;
END;
$pre$;
DO $legacy$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['anexos','atividades','formularios_recebidos','historico_chamados','mensagens'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('DROP POLICY IF EXISTS sp28_apenas_admin ON public.%I',t);
  EXECUTE format('CREATE POLICY sp28_apenas_admin ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT private.dashboard_admin())) WITH CHECK ((SELECT private.dashboard_admin()))',t);
  EXECUTE format('DROP POLICY IF EXISTS sp28_sem_anon ON public.%I',t);
  EXECUTE format('CREATE POLICY sp28_sem_anon ON public.%I AS RESTRICTIVE FOR ALL TO anon USING (false) WITH CHECK (false)',t);
 END LOOP;
END;
$legacy$;
CREATE TABLE IF NOT EXISTS public.registro_atividades (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 ocorrido_em timestamptz NOT NULL DEFAULT clock_timestamp(),
 ator_id uuid,
 origem text NOT NULL CHECK(origem IN ('usuario','servico','sql_ou_sistema')),
 tabela text NOT NULL,
 registro_id text,
 acao text NOT NULL CHECK(acao IN ('INSERT','UPDATE','DELETE')),
 campos text[] NOT NULL DEFAULT ARRAY[]::text[],
 anterior jsonb NOT NULL DEFAULT '{}'::jsonb,
 atual jsonb NOT NULL DEFAULT '{}'::jsonb
);
ALTER TABLE public.registro_atividades ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.registro_atividades FROM PUBLIC,anon,authenticated;
GRANT SELECT ON TABLE public.registro_atividades TO authenticated;
DROP POLICY IF EXISTS sp32_auditoria_leitura_admin ON public.registro_atividades;
CREATE POLICY sp32_auditoria_leitura_admin ON public.registro_atividades FOR SELECT TO authenticated USING ((SELECT private.dashboard_admin()));
DROP POLICY IF EXISTS sp32_auditoria_restrita ON public.registro_atividades;
CREATE POLICY sp32_auditoria_restrita ON public.registro_atividades AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT private.dashboard_admin())) WITH CHECK(false);
DROP POLICY IF EXISTS sp32_auditoria_sem_anon ON public.registro_atividades;
CREATE POLICY sp32_auditoria_sem_anon ON public.registro_atividades AS RESTRICTIVE FOR ALL TO anon USING(false) WITH CHECK(false);
CREATE INDEX IF NOT EXISTS registro_atividades_data_idx ON public.registro_atividades(ocorrido_em DESC,id DESC);
CREATE OR REPLACE FUNCTION private.sp32_registrar_atividade()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $audit$
DECLARE a jsonb:='{}'::jsonb; b jsonb:='{}'::jsonb; ch text[]; oldsafe jsonb; newsafe jsonb; keys text[]; who uuid;
BEGIN
 IF TG_TABLE_SCHEMA <> 'public' OR TG_TABLE_NAME NOT IN ('sellers','lojas_amazon','chamados','tickets_zendesk','tratativas','anexos_chamados','entradas_forms','usuarios','categorias_amazon') THEN RAISE EXCEPTION 'Origem não autorizada para auditoria'; END IF;
 IF TG_OP <> 'INSERT' THEN a:=to_jsonb(OLD); END IF;
 IF TG_OP <> 'DELETE' THEN b:=to_jsonb(NEW); END IF;
 SELECT coalesce(array_agg(k ORDER BY k),ARRAY[]::text[]) INTO ch FROM (SELECT jsonb_object_keys(a||b) AS k) q WHERE a->k IS DISTINCT FROM b->k AND k NOT IN ('atualizado_em','cadastro_atualizado_em');
 IF TG_OP='UPDATE' AND cardinality(ch)=0 THEN RETURN NEW; END IF;
 keys:=CASE TG_TABLE_NAME WHEN 'chamados' THEN ARRAY['status','importante_reuniao'] WHEN 'entradas_forms' THEN ARRAY['status','cadastro_status','origem_tipo'] WHEN 'usuarios' THEN ARRAY['cargo','ativo','precisa_trocar_senha'] ELSE ARRAY[]::text[] END;
 SELECT coalesce(jsonb_object_agg(k,a->k),'{}'::jsonb) INTO oldsafe FROM unnest(keys) k WHERE a ? k AND k=ANY(ch);
 SELECT coalesce(jsonb_object_agg(k,b->k),'{}'::jsonb) INTO newsafe FROM unnest(keys) k WHERE b ? k AND k=ANY(ch);
 who:=auth.uid();
 INSERT INTO public.registro_atividades(ator_id,origem,tabela,registro_id,acao,campos,anterior,atual) VALUES(who,CASE WHEN who IS NOT NULL THEN 'usuario' WHEN (SELECT auth.jwt()->>'role')='service_role' THEN 'servico' ELSE 'sql_ou_sistema' END,TG_TABLE_NAME,coalesce(b->>'id',a->>'id'),TG_OP,ch,oldsafe,newsafe);
 IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END;
$audit$;
REVOKE ALL ON FUNCTION private.sp32_registrar_atividade() FROM PUBLIC,anon,authenticated,service_role;
DO $triggers$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['sellers','lojas_amazon','chamados','tickets_zendesk','tratativas','anexos_chamados','entradas_forms','usuarios','categorias_amazon'] LOOP
  EXECUTE format('DROP TRIGGER IF EXISTS sp32_audit_change ON public.%I',t);
  EXECUTE format('CREATE TRIGGER sp32_audit_change AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION private.sp32_registrar_atividade()',t);
 END LOOP;
END;
$triggers$;
NOTIFY pgrst,'reload schema';