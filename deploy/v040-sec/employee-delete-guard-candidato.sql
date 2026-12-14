-- Candidato DEV. Instala somente proteções, não exclui ou desativa contas.
-- O DELETE em Auth continua exclusivamente pela API oficial no servidor.
BEGIN;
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
COMMIT;
