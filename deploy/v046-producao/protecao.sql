-- Delta restrito de segurança para a publicação v0.46. Nenhuma alteração de registros ou Auth.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='30s';
CREATE OR REPLACE FUNCTION private.sp40_mfa_session_ok()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
 SELECT (SELECT auth.uid()) IS NOT NULL
   AND (coalesce((SELECT auth.jwt())->>'aal','')='aal2'
     OR (coalesce((SELECT auth.jwt())->>'aal','')='aal1'
        AND NOT EXISTS (SELECT 1 FROM auth.mfa_factors f
          WHERE f.user_id=(SELECT auth.uid()) AND f.status='verified')));
$$;
REVOKE ALL ON FUNCTION private.sp40_mfa_session_ok() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.sp40_mfa_session_ok() TO authenticated;
CREATE OR REPLACE FUNCTION public.sp40_mfa_session_ok()
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO ''
AS $$ SELECT private.sp40_mfa_session_ok(); $$;
REVOKE ALL ON FUNCTION public.sp40_mfa_session_ok() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sp40_mfa_session_ok() TO authenticated;
CREATE OR REPLACE FUNCTION private.usuario_autenticado_ativo()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $$ SELECT private.sp40_mfa_session_ok() AND EXISTS(SELECT 1 FROM public.usuarios WHERE id=(SELECT auth.uid()) AND ativo IS TRUE AND precisa_trocar_senha IS FALSE); $$;
CREATE OR REPLACE FUNCTION private.usuario_ativo()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $$ SELECT private.usuario_autenticado_ativo(); $$;
CREATE OR REPLACE FUNCTION private.dashboard_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $$ SELECT private.usuario_autenticado_ativo() AND EXISTS(SELECT 1 FROM public.usuarios WHERE id=(SELECT auth.uid()) AND cargo='admin'); $$;
CREATE OR REPLACE FUNCTION private.eh_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $$ SELECT private.dashboard_admin(); $$;
-- A consulta resumida tambem deve respeitar MFA, sem depender do frontend.
CREATE OR REPLACE FUNCTION private.dashboard_status_leitura()
RETURNS TABLE(id uuid, status text, criado_em timestamp with time zone, atualizado_em timestamp with time zone)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
BEGIN
  IF NOT private.usuario_autenticado_ativo() OR NOT EXISTS (
    SELECT 1 FROM public.usuarios u WHERE u.id=(SELECT auth.uid()) AND u.cargo IN ('admin','usuario')
  ) THEN
    RAISE EXCEPTION 'Acesso não autorizado' USING ERRCODE='42501';
  END IF;
  RETURN QUERY SELECT c.id,c.status::text,c.criado_em::timestamptz,c.atualizado_em::timestamptz
  FROM public.chamados c ORDER BY COALESCE(c.atualizado_em,c.criado_em) DESC,c.id;
END;
$$;
REVOKE ALL ON FUNCTION private.dashboard_status_leitura() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.dashboard_status_leitura() TO authenticated;
REVOKE ALL ON FUNCTION public.dashboard_status_leitura() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dashboard_status_leitura() TO authenticated;
-- Verificar todos os RPCs privados, RLS, sessões antigas, redefinição, enrolamento e remoção de fator antes do COMMIT real.
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='30s';
CREATE OR REPLACE FUNCTION private.sp40_employee_has_links(p_id uuid)
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE link record; found_link boolean;
BEGIN
 -- Todas as FKs de perfil, inclusive vínculos futuros. Não permitir formatos inesperados.
 FOR link IN
 SELECT ns.nspname AS schema_name, rel.relname AS table_name, att.attname AS column_name,
        pg_catalog.cardinality(k.conkey) AS key_size, target.attname AS referenced_column
 FROM pg_catalog.pg_constraint k
 JOIN pg_catalog.pg_class rel ON rel.oid=k.conrelid
 JOIN pg_catalog.pg_namespace ns ON ns.oid=rel.relnamespace
 LEFT JOIN pg_catalog.pg_attribute att ON att.attrelid=k.conrelid AND att.attnum=k.conkey[1]
 LEFT JOIN pg_catalog.pg_attribute target ON target.attrelid=k.confrelid AND target.attnum=k.confkey[1]
 WHERE k.contype='f' AND k.confrelid='public.usuarios'::regclass
 LOOP
   IF link.key_size<>1 OR link.referenced_column IS DISTINCT FROM 'id' OR link.column_name IS NULL THEN RETURN true; END IF;
   EXECUTE pg_catalog.format('SELECT EXISTS(SELECT 1 FROM %I.%I WHERE %I=$1)',link.schema_name,link.table_name,link.column_name)
   INTO found_link USING p_id;
   IF found_link THEN RETURN true; END IF;
 END LOOP;
 -- Referências históricas sem FK e propriedade de armazenamento.
 RETURN EXISTS(SELECT 1 FROM public.registro_atividades WHERE ator_id=p_id)
 OR EXISTS(SELECT 1 FROM public.eventos_sistema WHERE ator_id=p_id)
 OR EXISTS(SELECT 1 FROM storage.objects WHERE owner=p_id OR owner_id=p_id::text)
 OR EXISTS(SELECT 1 FROM storage.buckets WHERE owner=p_id OR owner_id=p_id::text);
END;
$$;
REVOKE ALL ON FUNCTION private.sp40_employee_has_links(uuid) FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION private.sp40_guard_employee_delete()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $$
BEGIN
 IF OLD.cargo IS DISTINCT FROM 'usuario' OR OLD.ativo IS DISTINCT FROM false THEN
   RAISE EXCEPTION 'Somente conta comum previamente desativada pode ser excluída' USING ERRCODE='23503';
 END IF;
 IF private.sp40_employee_has_links(OLD.id) THEN
   RAISE EXCEPTION 'Conta com histórico vinculado: mantenha desativada' USING ERRCODE='23503';
 END IF;
 RETURN OLD;
END;
$$;
REVOKE ALL ON FUNCTION private.sp40_guard_employee_delete() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER sp40_guard_employee_delete BEFORE DELETE ON public.usuarios
FOR EACH ROW EXECUTE FUNCTION private.sp40_guard_employee_delete();
CREATE OR REPLACE FUNCTION private.sp40_employee_delete_ready(p_id uuid)
RETURNS boolean LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path TO ''
AS $$
 SELECT EXISTS(SELECT 1 FROM pg_catalog.pg_trigger WHERE tgrelid='public.usuarios'::regclass AND tgname='sp40_guard_employee_delete' AND tgenabled IN ('O','A') AND tgfoid='private.sp40_guard_employee_delete()'::regprocedure)
 AND EXISTS(SELECT 1 FROM public.usuarios WHERE id=p_id AND cargo='usuario' AND ativo IS FALSE)
 AND NOT private.sp40_employee_has_links(p_id);
$$;
REVOKE ALL ON FUNCTION private.sp40_employee_delete_ready(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.sp40_employee_delete_ready(uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.sp40_employee_delete_ready(p_id uuid)
RETURNS boolean LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path TO ''
AS $$ SELECT private.sp40_employee_delete_ready(p_id); $$;
REVOKE ALL ON FUNCTION public.sp40_employee_delete_ready(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sp40_employee_delete_ready(uuid) TO service_role;
DO $$ BEGIN
 IF has_function_privilege('anon','public.sp40_employee_delete_ready(uuid)','EXECUTE')
 OR has_function_privilege('authenticated','public.sp40_employee_delete_ready(uuid)','EXECUTE')
 OR NOT has_function_privilege('service_role','public.sp40_employee_delete_ready(uuid)','EXECUTE')
 OR public.sp40_employee_delete_ready('00000000-0000-4000-8000-000000000000'::uuid)
 THEN RAISE EXCEPTION 'Falha na proteção de exclusão'; END IF;
END $$;
DO $check$
DECLARE
 admin_id uuid;
 common_id uuid;
BEGIN
 IF current_setting('transaction_read_only')='on' THEN RAISE EXCEPTION 'Conexão de leitura'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.usuarios u JOIN auth.users a ON a.id=u.id WHERE u.cargo='admin' AND u.ativo AND NOT u.precisa_trocar_senha AND NOT EXISTS(SELECT 1 FROM auth.mfa_factors f WHERE f.user_id=u.id AND f.status='verified')) THEN
   RAISE EXCEPTION 'Sem administrador ativo de contingência sem MFA';
 END IF;
 IF has_function_privilege('anon','public.sp40_mfa_session_ok()','EXECUTE') OR NOT has_function_privilege('authenticated','public.sp40_mfa_session_ok()','EXECUTE') THEN RAISE EXCEPTION 'ACL MFA inesperada'; END IF;
 SELECT id INTO admin_id FROM public.usuarios WHERE cargo='admin' AND ativo AND NOT precisa_trocar_senha AND NOT EXISTS (SELECT 1 FROM auth.mfa_factors f WHERE f.user_id=usuarios.id AND f.status='verified') LIMIT 1;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',admin_id::text,'role','authenticated','aal','aal1')::text,true);
 IF NOT private.sp40_mfa_session_ok() OR NOT private.dashboard_admin() OR NOT private.eh_admin() OR NOT private.usuario_ativo() THEN RAISE EXCEPTION 'Administrador bloqueado'; END IF;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',admin_id::text,'role','authenticated')::text,true);
 IF private.sp40_mfa_session_ok() OR private.dashboard_admin() THEN RAISE EXCEPTION 'Acesso sem AAL'; END IF;
 SELECT id INTO common_id FROM public.usuarios WHERE cargo='usuario' AND ativo AND NOT precisa_trocar_senha AND NOT EXISTS (SELECT 1 FROM auth.mfa_factors f WHERE f.user_id=usuarios.id AND f.status='verified') LIMIT 1;
 IF common_id IS NOT NULL THEN
   PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',common_id::text,'role','authenticated','aal','aal1')::text,true);
   IF NOT private.usuario_ativo() OR private.dashboard_admin() OR private.eh_admin() THEN RAISE EXCEPTION 'Permissão de usuário comum inesperada'; END IF;
 END IF;
 PERFORM set_config('request.jwt.claims','{}',true);
 IF private.sp40_mfa_session_ok() OR private.dashboard_admin() THEN RAISE EXCEPTION 'Sessão anônima indevidamente aceita'; END IF;
END $check$;
COMMIT;
